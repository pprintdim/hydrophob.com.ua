<?php
// Довідник міст і відділень/поштоматів Нової Пошти для чекауту — порт 1:1 з
// еталона autochemicals.com.ua (catalog/controller/checkout/novaposhta.php).
// Відмінності: type=all (відділення й поштомати разом) і порожній q — перші точки міста.
class ControllerCheckoutNovaposhta extends Controller {
    const NP_API_URL = 'https://api.novaposhta.ua/v2.0/json/';
    const CACHE_TTL = 3600;

    public function index() {
        $action = isset($this->request->get['action']) ? $this->request->get['action'] : '';
        $this->response->addHeader('Content-Type: application/json');

        // не відкритий проксі до API НП з нашим ключем (аудит M6): 150 запитів / 5 хв з IP.
        // Ліміт діє лише там, де є бібліотека formguard (еталон autochemicals).
        if (is_file(DIR_SYSTEM . 'library/formguard.php')) {
            $this->load->library('formguard');

            if ($this->formguard->check('novaposhta', array('ip' => array(150, 300)), false)) {
                $this->response->setOutput(json_encode([]));

                return;
            }
        }

        if ($action === 'cities') {
            $this->searchCities();
        } elseif ($action === 'warehouses') {
            $this->getWarehouses();
        } else {
            $this->response->setOutput(json_encode([]));
        }
    }

    private function getApiKey() {
        return ($this->config->get('shipping_delivery_novaposhta_api_key') ?: $this->config->get('shipping_novaposhta_api_key')) ?: '';
    }

    private function searchCities() {
        $q = isset($this->request->get['q']) ? trim($this->request->get['q']) : '';

        if (strlen($q) < 2) {
            $this->response->setOutput(json_encode([]));
            return;
        }

        $cache_key = 'np.cities.' . md5(function_exists('mb_strtolower') ? mb_strtolower($q, 'UTF-8') : strtolower($q));
        $cached = $this->cache->get($cache_key);

        if ($cached !== false) {
            $this->response->setOutput(json_encode($cached));
            return;
        }

        $payload = json_encode([
            'apiKey'           => $this->getApiKey(),
            'modelName'        => 'Address',
            'calledMethod'     => 'searchSettlements',
            'methodProperties' => [
                'CityName' => $q,
                'Limit'    => 10,
                'Page'     => 1
            ]
        ]);

        $raw  = $this->httpPost(self::NP_API_URL, $payload);
        $data = json_decode($raw, true);

        $cities = [];
        if (!empty($data['data'][0]['Addresses'])) {
            foreach ($data['data'][0]['Addresses'] as $item) {
                $parts = explode(',', $item['Present']);
                $cities[] = [
                    'ref'    => $item['DeliveryCity'],
                    'name'   => trim($parts[0]),
                    'label'  => $item['Present']
                ];
            }
        }

        $this->cache->set($cache_key, $cities);
        $this->response->setOutput(json_encode($cities));
    }

    private function getWarehouses() {
        $city_ref = isset($this->request->get['city_ref']) ? trim($this->request->get['city_ref']) : '';
        $query = isset($this->request->get['q']) ? trim($this->request->get['q']) : '';
        $ref = isset($this->request->get['ref']) ? trim($this->request->get['ref']) : '';
        // тип точки з чекауту: відділення або поштомат (пошук за ref — без фільтра)
        $type = isset($this->request->get['type']) && in_array($this->request->get['type'], array('postomat', 'all'), true) ? $this->request->get['type'] : 'branch';

        // ref-и НП — UUID; інше не шлемо в API і не плодимо ним ключі кешу
        $uuid = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

        if (!preg_match($uuid, $city_ref) || ($ref !== '' && !preg_match($uuid, $ref))) {
            $city_ref = '';
        }

        if (!$city_ref) {
            $this->response->setOutput(json_encode([]));
            return;
        }

        $normalized_query = function_exists('mb_strtolower') ? mb_strtolower($query, 'UTF-8') : strtolower($query);
        $cache_key = 'np.warehouses.' . md5($city_ref . '|' . $normalized_query . '|' . $ref . '|' . ($ref === '' ? $type : ''));
        $cached = $this->cache->get($cache_key);

        if ($cached !== false) {
            $this->response->setOutput(json_encode($cached));
            return;
        }

        $method_properties = [
            'CityRef'  => $city_ref,
            'Language' => 'UA'
        ];

        if ($query !== '') {
            $method_properties['FindByString'] = $query;
        }

        if ($ref === '') {
            $method_properties['Limit'] = 300; // з запасом: далі відсіюємо за типом і лишаємо 50
            $method_properties['Page'] = 1;
        }

        if ($ref !== '') {
            $method_properties['Ref'] = $ref;
        }

        // поштомати просимо в API за їхніми типами (у загальній видачі першими йдуть сотні відділень);
        // відділення — загальний запит, з якого відкидаємо поштомати
        $postomat_types = ['f9316480-5f2d-425d-bc2c-ac7cd29decf0', '95dc212d-479c-4ffb-a8ab-8c1b9073d0bc']; // Поштомат, Поштомат ПриватБанку
        $requests = ($ref === '' && $type === 'postomat') ? $postomat_types : [''];

        $warehouses = [];
        $seen = [];

        foreach ($requests as $type_ref) {
            $props = $method_properties;

            if ($type_ref !== '') {
                $props['TypeOfWarehouseRef'] = $type_ref;
            }

            $payload = json_encode([
                'apiKey'           => $this->getApiKey(),
                'modelName'        => 'Address',
                'calledMethod'     => 'getWarehouses',
                'methodProperties' => $props
            ]);

            $data = json_decode($this->httpPost(self::NP_API_URL, $payload), true);

            foreach ((array)($data['data'] ?? []) as $item) {
                $is_postomat = in_array($item['TypeOfWarehouse'] ?? '', $postomat_types, true) || (isset($item['CategoryOfWarehouse']) && $item['CategoryOfWarehouse'] === 'Postomat') || mb_stripos((string)$item['Description'], 'оштомат') !== false;

                if (($ref === '' && $type !== 'all' && ($type === 'postomat') !== $is_postomat) || isset($seen[$item['Ref']])) {
                    continue;
                }

                $seen[$item['Ref']] = true;
                $warehouses[] = [
                    'ref'  => $item['Ref'],
                    'name' => $item['Description']
                ];

                if (count($warehouses) >= 50) {
                    break 2;
                }
            }
        }

        $this->cache->set($cache_key, $warehouses);
        $this->response->setOutput(json_encode($warehouses));
    }

    /**
     * Звірка вибору з чекауту з довідником НП (виклик з checkout/checkout/confirm, не з браузера) —
     * порт з еталона autochemicals (2026-12-10): місто й відділення приймаються лише обрані з підказок.
     * $args: city_ref, wh_ref (необовʼязково — лише коли перевіряємо й відділення), type (branch|postomat|all).
     * Повертає ['ok' => true, 'city' => назва, 'address' => опис відділення] | ['ok' => false, 'field' => city|address]
     * | null — API недоступне (замовлення тоді не блокуємо).
     */
    public function verify($args = array()) {
        $uuid = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';

        if (!is_array($args)) {
            return array('ok' => false, 'field' => 'city');
        }

        $city_ref = trim((string)($args['city_ref'] ?? ''));
        $wh_ref = trim((string)($args['wh_ref'] ?? ''));
        $type = in_array(($args['type'] ?? ''), array('postomat', 'all'), true) ? $args['type'] : 'branch';

        if (!preg_match($uuid, $city_ref)) {
            return array('ok' => false, 'field' => 'city');
        }

        $city = $this->cache->get('np.city.' . $city_ref);

        if ($city === false) {
            $data = json_decode($this->httpPost(self::NP_API_URL, json_encode([
                'apiKey'           => $this->getApiKey(),
                'modelName'        => 'Address',
                'calledMethod'     => 'getCities',
                'methodProperties' => ['Ref' => $city_ref]
            ])), true);

            if (!isset($data['success'])) {
                return null;
            }

            $city = !empty($data['data'][0]['Description']) ? (string)$data['data'][0]['Description'] : '';
            $this->cache->set('np.city.' . $city_ref, $city);
        }

        if ($city === '') {
            return array('ok' => false, 'field' => 'city');
        }

        $result = array('ok' => true, 'city' => $city, 'address' => '');

        if (!isset($args['wh_ref'])) {
            return $result;
        }

        if (!preg_match($uuid, $wh_ref)) {
            return array('ok' => false, 'field' => 'address');
        }

        $wh = $this->cache->get('np.wh.' . $city_ref . '.' . $wh_ref);

        if ($wh === false) {
            $data = json_decode($this->httpPost(self::NP_API_URL, json_encode([
                'apiKey'           => $this->getApiKey(),
                'modelName'        => 'Address',
                'calledMethod'     => 'getWarehouses',
                'methodProperties' => ['CityRef' => $city_ref, 'Ref' => $wh_ref, 'Language' => 'UA']
            ])), true);

            if (!isset($data['success'])) {
                return null;
            }

            $wh = array();

            if (!empty($data['data'][0]) && ($data['data'][0]['Ref'] ?? '') === $wh_ref && ($data['data'][0]['CityRef'] ?? $city_ref) === $city_ref) {
                $item = $data['data'][0];
                $postomat_types = ['f9316480-5f2d-425d-bc2c-ac7cd29decf0', '95dc212d-479c-4ffb-a8ab-8c1b9073d0bc'];
                $wh = array(
                    'name' => (string)$item['Description'],
                    'type' => (in_array($item['TypeOfWarehouse'] ?? '', $postomat_types, true) || ($item['CategoryOfWarehouse'] ?? '') === 'Postomat' || mb_stripos((string)$item['Description'], 'оштомат') !== false) ? 'postomat' : 'branch'
                );
            }

            $this->cache->set('np.wh.' . $city_ref . '.' . $wh_ref, $wh);
        }

        if (!$wh || ($type !== 'all' && $wh['type'] !== $type)) {
            return array('ok' => false, 'field' => 'address');
        }

        $result['address'] = $wh['name'];

        return $result;
    }

    private function httpPost($url, $payload) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($ch, CURLOPT_TIMEOUT, 20);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 5);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        $result = curl_exec($ch);
        curl_close($ch);
        return $result ?: '{}';
    }
}
