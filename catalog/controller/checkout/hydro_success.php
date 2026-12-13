<?php
/**
 * Сторінка успішного замовлення hydrophob.net.ua.
 * Route: checkout/hydro_success&token=...
 * Відкривається ОДИН раз за унікальним токеном (api/storage/orders/<token>.json), повторний
 * візит чи невалідний токен -> 404.
 */
class ControllerCheckoutHydroSuccess extends Controller {
	public function index() {
		$token = (string)($this->request->get['token'] ?? '');

		if (!preg_match('/^[a-f0-9]{32,80}$/', $token)) {
			return $this->notFound();
		}

		$root = DIR_APPLICATION . '../';
		// те саме сховище, що в api/bootstrap.php (поза веб-коренем, якщо тека є)
		$outside = dirname(realpath($root), 2) . '/api-storage';
		$file = (is_dir($outside) ? $outside . '/' : $root . 'api/storage/') . 'orders/' . $token . '.json';
		$order = is_file($file) ? json_decode((string)file_get_contents($file), true) : null;

		if (!$order || !empty($order['used'])) {
			return $this->notFound();
		}

		// позначаємо використаним — вдруге сторінка не відкриється
		$order['used'] = true;
		$order['used_at'] = date('c');
		file_put_contents($file, json_encode($order, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

		$data['order_id'] = $order['order_id'] ?? '';
		$data['total'] = (float)($order['total'] ?? 0);
		$data['home'] = $this->url->link('common/home');

		// GA4/Ads/GTM — з налаштувань (config_analytics_*), як на головній: .env цього сайту ID не містить
		$data['analytics_head'] = $this->load->controller('common/analytics');
		$data['analytics'] = array(
			'gtm'      => trim((string)$this->config->get('config_analytics_gtm')),
			'ga4'      => trim((string)$this->config->get('config_analytics_ga4')),
			'ads'      => trim((string)$this->config->get('config_analytics_ads')),
			'adsLabel' => trim((string)$this->config->get('config_analytics_ads_label')),
		);

		// purchase: позиції з json замовлення; не шлемо, якщо WayForPay уже повідомив про відмову оплати
		$items = array();
		foreach ((array)($order['items'] ?? array()) as $line) {
			$items[] = array(
				'item_id'       => (string)($line['id'] ?? ''),
				'item_name'     => (string)($line['name'] ?? ''),
				'item_brand'    => 'Hydrophob',
				'item_category' => (string)($line['category'] ?? ''),
				'price'         => (float)($line['price'] ?? 0),
				'quantity'      => (int)($line['quantity'] ?? 1),
			);
		}
		$paymentStatus = (string)($order['payment_status'] ?? 'n/a');
		$data['purchase_json'] = json_encode(array(
			'transaction_id' => (string)$data['order_id'],
			'value'          => $data['total'],
			'currency'       => 'UAH',
			'payment_type'   => (string)($order['payment'] ?? ''),
			'items'          => $items,
		), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
		$data['send_purchase'] = strpos($paymentStatus, 'failed') !== 0;
		$data['asset_version'] = (string)max(1, (int)@filemtime(DIR_APPLICATION . '../catalog/view/theme/default/stylesheet/hydrophob.css'), (int)@filemtime(DIR_APPLICATION . '../catalog/view/theme/default/javascript/hydrophob.js'), (int)@filemtime(DIR_APPLICATION . '../catalog/view/theme/default/javascript/hydrophob-checkout.js'));

		$this->document->setTitle('Замовлення прийнято — Hydrophob');

		$this->response->setOutput($this->load->view('checkout/hydro_success', $data));
	}

	private function readEnv($file) {
		$env = array();
		if (is_file($file)) {
			foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
				$line = trim($line);
				if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
					continue;
				}
				list($k, $v) = explode('=', $line, 2);
				$v = trim($v);
				if ($v !== '' && ($v[0] === '"' || $v[0] === "'")) {
					$v = trim($v, $v[0]);
				}
				$env[trim($k)] = $v;
			}
		}
		return $env;
	}

	/** Невалідний або вже використаний токен — чесний 404. */
	private function notFound() {
		$this->response->addHeader($this->request->server['SERVER_PROTOCOL'] . ' 404 Not Found');
		return new Action('error/not_found');
	}
}
