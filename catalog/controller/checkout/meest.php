<?php
// Порт 1:1 з еталона autochemicals.com.ua (catalog/controller/checkout/meest.php);
// додано type=all (відділення й поштомати разом).
// Підказки міст і відділень Meest для чекауту. Джерело — публічне API Meest
// (ключ не потрібен): /branches?city=<назва> повертає відділення й поштомати
// всіх міст, назва яких починається з рядка; адресу відділення віддає лише
// /branches/<id>, тому адреси добираються ліниво, по кілька за запит, і
// довго лежать у кеші — публічне API швидко відповідає 429 на серії запитів.
class ControllerCheckoutMeest extends Controller {
    const API_URL = 'https://publicapi.meest.com/';
    const TTL_LIST = 21600;    // список міст/відділень — 6 год
    const TTL_DETAIL = 604800; // адреса відділення — 7 діб
    const DETAIL_PER_CALL = 6; // скільки адрес добирати за один запит

    public function index() {
        $action = isset($this->request->get['action']) ? $this->request->get['action'] : '';
        $this->response->addHeader('Content-Type: application/json');

        // той самий ліміт, що й у проксі Нової Пошти: 150 запитів / 5 хв з IP
        // (лише там, де є бібліотека formguard — еталон autochemicals)
        if (is_file(DIR_SYSTEM . 'library/formguard.php')) {
            $this->load->library('formguard');

            if ($this->formguard->check('meest', array('ip' => array(150, 300)), false)) {
                $this->response->setOutput(json_encode([]));

                return;
            }
        }

        if ($action === 'cities') {
            $this->searchCities();
        } elseif ($action === 'branches') {
            $this->getBranches();
        } else {
            $this->response->setOutput(json_encode([]));
        }
    }

    private function lang() {
        return (substr((string)$this->config->get('config_language'), 0, 2) == 'ru') ? 'ru' : 'ua';
    }

    private function searchCities() {
        $q = isset($this->request->get['q']) ? trim($this->request->get['q']) : '';

        if (utf8_strlen($q) < 2) {
            $this->response->setOutput(json_encode([]));
            return;
        }

        $lang = $this->lang();
        $cache_key = 'cities.' . $lang . '.' . md5(utf8_strtolower($q));
        $cities = $this->cacheGet($cache_key, self::TTL_LIST);

        if ($cities === null) {
            $items = $this->fetchBranchList($q);
            $cities = [];

            if ($items === null) {
                // збій або ліміт API — порожня відповідь без кешування
                $this->response->setOutput(json_encode([]));
                return;
            }

            $groups = [];

            foreach ($items as $item) {
                $city_id = trim((string)($item['city_id'] ?? ''));
                $name_ua = trim((string)($item['city']['ua'] ?? ''));
                $name = trim((string)($item['city'][$lang] ?? '')) ?: $name_ua;

                if ($city_id === '' || $name === '') {
                    continue;
                }

                if (!isset($groups[$city_id])) {
                    $groups[$city_id] = ['ref' => $city_id, 'name' => $name, 'name_ua' => $name_ua, 'count' => 0];
                }

                $groups[$city_id]['count']++;
            }

            // великі міста (більше точок) — першими
            usort($groups, function ($a, $b) {
                return $b['count'] - $a['count'];
            });

            foreach (array_slice($groups, 0, 10) as $group) {
                $cities[] = [
                    'ref'   => $group['ref'],
                    'name'  => $group['name'],
                    'label' => $group['name'],
                    'city'  => $group['name_ua']
                ];

                // назва потрібна для /branches?city=…, коли фронт пришле лише ref
                $this->cacheSet('cityname.' . md5($group['ref']), $group['name_ua']);
            }

            $this->cacheSet($cache_key, $cities);
        }

        $this->response->setOutput(json_encode($cities, JSON_UNESCAPED_UNICODE));
    }

    private function getBranches() {
        $city_ref = isset($this->request->get['city_ref']) ? trim($this->request->get['city_ref']) : '';
        $city = isset($this->request->get['city']) ? trim($this->request->get['city']) : '';
        $type = isset($this->request->get['type']) && in_array($this->request->get['type'], array('postomat', 'all'), true) ? $this->request->get['type'] : 'branch';
        $q = isset($this->request->get['q']) ? trim($this->request->get['q']) : '';

        if ($city_ref === '' && $city === '') {
            $this->response->setOutput(json_encode([]));
            return;
        }

        if ($city_ref !== '') {
            $cached_name = $this->cacheGet('cityname.' . md5($city_ref), self::TTL_LIST);

            if (is_string($cached_name) && $cached_name !== '') {
                $city = $cached_name;
            }
        }

        // у полі може стояти представлення з області («Бровари, Київська обл.»)
        $city = trim((string)preg_replace('/^(м\.|с\.|смт\.?)\s*/ui', '', explode(',', $city)[0]));

        if (utf8_strlen($city) < 2) {
            $this->response->setOutput(json_encode([]));
            return;
        }

        $lang = $this->lang();
        $list_key = 'branches.' . md5(utf8_strtolower($city));
        $all = $this->cacheGet($list_key, self::TTL_LIST);

        if ($all === null) {
            $items = $this->fetchBranchList($city);

            if ($items === null) {
                $this->response->setOutput(json_encode([]));
                return;
            }

            $all = [];

            foreach ($items as $item) {
                $ref = trim((string)($item['br_id'] ?? ''));

                if ($ref === '') {
                    continue;
                }

                $type_public = $item['type_public'] ?? '';

                $all[] = [
                    'ref'     => $ref,
                    'city_id' => trim((string)($item['city_id'] ?? '')),
                    'city'    => trim((string)($item['city']['ua'] ?? '')),
                    'num'     => trim((string)($item['num_showcase'] ?? '')),
                    'type'    => (mb_stripos(is_array($type_public) ? implode(' ', $type_public) : (string)$type_public, 'оштомат') !== false) ? 'postomat' : 'branch'
                ];
            }

            $this->cacheSet($list_key, $all);
        }

        $rows = [];

        foreach ($all as $row) {
            if ($type !== 'all' && $row['type'] != $type) {
                continue;
            }

            if ($city_ref !== '' ? $row['city_id'] !== $city_ref : utf8_strtolower($row['city']) !== utf8_strtolower($city)) {
                continue;
            }

            $rows[] = $row;
        }

        // «№2» має стояти перед «№12»
        usort($rows, function ($a, $b) {
            return (int)$a['num'] - (int)$b['num'];
        });

        $kinds = array(
            'postomat' => ($lang == 'ru' ? 'Почтомат' : 'Поштомат'),
            'branch'   => ($lang == 'ru' ? 'Отделение' : 'Відділення')
        );
        $q_l = utf8_strtolower($q);
        $q_digits = preg_match('/^\d+$/', $q) ? $q : '';

        $branches = [];
        $fetched = 0;

        foreach ($rows as $row) {
            $detail = $this->cacheGet('detail.' . md5($row['ref']), self::TTL_DETAIL);

            // адресу знаємо лише з картки відділення — добираємо кілька за раз
            if ($detail === null && $fetched < self::DETAIL_PER_CALL) {
                $fetched++;
                $detail = $this->fetchBranchDetail($row['ref']);

                if ($detail === null) {
                    $fetched = self::DETAIL_PER_CALL; // ліміт або збій — решту наступного разу
                } else {
                    $this->cacheSet('detail.' . md5($row['ref']), $detail);
                }
            }

            $address = '';

            if (is_array($detail)) {
                $address = trim((string)($detail[$lang] ?? '')) ?: trim((string)($detail['ua'] ?? ''));
            }

            $name = $kinds[$row['type']] . ($row['num'] !== '' ? ' №' . $row['num'] : '') . ($address !== '' ? ': ' . $address : '');

            if ($q !== '') {
                // цифри — початок номера («2» → №2, №20…, але не №12) або номер будинку в адресі
                if ($q_digits !== '') {
                    $match = (strpos($row['num'], $q_digits) === 0) || ($address !== '' && strpos($address, $q_digits) !== false);
                } else {
                    $match = (utf8_strpos(utf8_strtolower($name), $q_l) !== false);
                }

                if (!$match) {
                    continue;
                }
            }

            $branches[] = ['ref' => $row['ref'], 'name' => $name];

            if (count($branches) >= 40) {
                break;
            }
        }

        $this->response->setOutput(json_encode($branches, JSON_UNESCAPED_UNICODE));
    }

    /**
     * Звірка вибору з чекауту з довідником Meest (виклик з checkout/checkout/confirm, не з браузера) —
     * порт з еталона autochemicals (2026-12-10).
     * $args: city_ref (city_id), city (назва з поля), br_ref (необовʼязково), type (branch|postomat|all).
     * Повертає ['ok' => true, 'city' => назва, 'address' => ''] | ['ok' => false, 'field' => city|address]
     * | null — API недоступне (замовлення тоді не блокуємо).
     */
    public function verify($args = array()) {
        if (!is_array($args)) {
            return array('ok' => false, 'field' => 'city');
        }

        $city_ref = trim((string)($args['city_ref'] ?? ''));
        $br_ref = trim((string)($args['br_ref'] ?? ''));
        $type = in_array(($args['type'] ?? ''), array('postomat', 'all'), true) ? $args['type'] : 'branch';

        if ($city_ref === '' || !preg_match('/^[0-9a-z-]{8,64}$/i', $city_ref)) {
            return array('ok' => false, 'field' => 'city');
        }

        $name = $this->cacheGet('cityname.' . md5($city_ref), self::TTL_LIST);
        $city = (is_string($name) && $name !== '') ? $name : trim((string)($args['city'] ?? ''));
        $city = trim((string)preg_replace('/^(м\.|с\.|смт\.?)\s*/ui', '', explode(',', $city)[0]));

        if (utf8_strlen($city) < 2) {
            return array('ok' => false, 'field' => 'city');
        }

        $all = $this->cacheGet('branches.' . md5(utf8_strtolower($city)), self::TTL_LIST);

        if ($all === null) {
            $items = $this->fetchBranchList($city);

            if ($items === null) {
                return null;
            }

            $all = array();

            foreach ($items as $item) {
                $ref = trim((string)($item['br_id'] ?? ''));

                if ($ref === '') {
                    continue;
                }

                $type_public = $item['type_public'] ?? '';

                $all[] = array(
                    'ref'     => $ref,
                    'city_id' => trim((string)($item['city_id'] ?? '')),
                    'city'    => trim((string)($item['city']['ua'] ?? '')),
                    'num'     => trim((string)($item['num_showcase'] ?? '')),
                    'type'    => (mb_stripos(is_array($type_public) ? implode(' ', $type_public) : (string)$type_public, 'оштомат') !== false) ? 'postomat' : 'branch'
                );
            }

            $this->cacheSet('branches.' . md5(utf8_strtolower($city)), $all);
        }

        $city_name = '';
        $branch_ok = false;

        foreach ((array)$all as $row) {
            if (($row['city_id'] ?? '') !== $city_ref) {
                continue;
            }

            $city_name = $row['city'];

            if ($br_ref !== '' && $row['ref'] === $br_ref && ($type === 'all' || $row['type'] === $type)) {
                $branch_ok = true;
            }
        }

        if ($city_name === '') {
            return array('ok' => false, 'field' => 'city');
        }

        if (isset($args['br_ref']) && !$branch_ok) {
            return array('ok' => false, 'field' => 'address');
        }

        return array('ok' => true, 'city' => $city_name, 'address' => '');
    }

    // Список відділень усіх міст, назва яких починається з рядка. null — збій/ліміт.
    private function fetchBranchList($city) {
        $data = $this->httpGet(self::API_URL . 'branches?' . http_build_query(['city' => $city, 'lang' => 'ua']));

        if ($data === null) {
            return null;
        }

        // status 0 з порожнім result — просто нічого не знайдено
        if (empty($data['result']) || !is_array($data['result'])) {
            return [];
        }

        return $data['result'];
    }

    // Адреса відділення у двох мовах. null — збій/ліміт, [] — адреси нема.
    private function fetchBranchDetail($ref) {
        $data = $this->httpGet(self::API_URL . 'branches/' . rawurlencode($ref), 4);

        if ($data === null) {
            return null;
        }

        $item = isset($data['result'][0]) ? $data['result'][0] : (isset($data['result']) && is_array($data['result']) ? $data['result'] : []);
        $address = [];

        foreach (['ua', 'ru'] as $lang) {
            $parts = [];

            foreach (['street', 'street_number', 'addr', 'address_more'] as $field) {
                $value = isset($item[$field]) ? $item[$field] : '';
                $value = is_array($value) ? (isset($value[$lang]) ? $value[$lang] : (isset($value['ua']) ? $value['ua'] : '')) : (string)$value;
                $value = trim($value);

                if ($value !== '' && !in_array($value, $parts)) {
                    $parts[] = $value;
                }
            }

            $address[$lang] = $parts ? implode(', ', $parts) : '';
        }

        return $address;
    }

    private function httpGet($url, $timeout = 5) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, $timeout);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 3);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Accept: application/json']);
        $out = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);

        if ($out === false || $code !== 200) {
            return null; // 429, таймаут, 5xx
        }

        $data = json_decode((string)$out, true);

        return is_array($data) ? $data : null;
    }

    // Власний файловий кеш: стандартний $this->cache живе рівно cache_expire (година),
    // а довідник Meest має лежати годинами/добами, щоб не впиратись у ліміт API.
    private function cacheGet($key, $ttl) {
        $file = DIR_CACHE . 'meest.' . preg_replace('/[^a-z0-9_.-]/i', '', $key) . '.json';

        if (!is_file($file) || (time() - (int)filemtime($file)) > $ttl) {
            return null;
        }

        return json_decode((string)file_get_contents($file), true);
    }

    private function cacheSet($key, $value) {
        $file = DIR_CACHE . 'meest.' . preg_replace('/[^a-z0-9_.-]/i', '', $key) . '.json';

        @file_put_contents($file, json_encode($value, JSON_UNESCAPED_UNICODE), LOCK_EX);
    }
}
