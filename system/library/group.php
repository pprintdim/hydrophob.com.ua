<?php
/**
 * Спільна база клієнтів групи магазинів (stores.crm).
 *
 * Магазин працює як звичайний окремий магазин; цей клас лише доповнює його:
 * впізнає покупця з іншого магазину групи, підтягує його дані й адреси,
 * показує плашки замовлень з інших магазинів і штовхає туди свої.
 *
 * Усі виклики «мʼякі»: CRM недоступна — метод мовчки повертає порожнє,
 * магазин працює далі. Нічого з цього не має ламати оформлення замовлення.
 *
 * Налаштування — константи в config.php магазину:
 *   GROUP_API_URL      https://46.224.100.254:8442/crm/api/group
 *   GROUP_API_TOKEN    токен магазину, виданий у CRM («Клієнти групи → Магазини»)
 *   GROUP_API_INSECURE true, якщо CRM на самопідписаному сертифікаті (IP без домену)
 */
class Group {
	private $registry;
	private $url;
	private $token;
	private $insecure;
	private $timeout = 4;

	public function __construct($registry) {
		$this->registry = $registry;
		$this->url = defined('GROUP_API_URL') ? rtrim((string)GROUP_API_URL, '/') : '';
		$this->token = defined('GROUP_API_TOKEN') ? (string)GROUP_API_TOKEN : '';
		$this->insecure = defined('GROUP_API_INSECURE') && GROUP_API_INSECURE;
	}

	public function enabled() {
		return $this->url !== '' && $this->token !== '' && function_exists('curl_init');
	}

	/**
	 * Телефон одним правилом на всі форми магазину і на CRM: український
	 * мобільний → +380XXXXXXXXX. Не схоже на телефон — порожній рядок,
	 * тож перевірка форми бачить «телефону немає», а не сміття.
	 */
	// ── Єдина форма відповіді ajax-форм групи ─────────────────────────────
	// Контролери історично складали помилки в $json['error'] як мапу полів
	// (+ ключ 'warning' для загальної). Тут це зводиться до того самого
	// вигляду, що й у чекауті:
	//   {"success":…, "message":…, "error":"<загальний текст>",
	//    "errors":{"<поле>":"<текст>"}, "redirect":…}
	// Старий ключ лишається читабельним для фронта: якщо мапа порожня,
	// error просто стає рядком.
	public static function formJson(array $json) {
		if (isset($json['error']) && is_array($json['error'])) {
			$errors = $json['error'];

			$warning = isset($errors['warning']) ? (string)$errors['warning'] : '';
			unset($errors['warning']);

			// завжди обʼєкт у JSON, навіть порожній ({} замість [])
			$json['errors'] = (object)$errors;
			$json['error'] = $warning !== '' ? $warning : ($errors ? (string)reset($errors) : '');
		}

		return $json;
	}

	public static function normalizePhone($phone) {
		$digits = preg_replace('/\D+/', '', (string)$phone);

		if ($digits === '') {
			return '';
		}

		if (strlen($digits) == 10 && $digits[0] === '0') {
			return '+38' . $digits;
		}

		if (strlen($digits) == 11 && strpos($digits, '80') === 0) {
			return '+3' . $digits;
		}

		if (strlen($digits) == 12 && strpos($digits, '380') === 0) {
			return '+' . $digits;
		}

		if (strlen($digits) == 9) {
			return '+380' . $digits;
		}

		return strlen($digits) >= 10 ? '+' . $digits : '';
	}

	/**
	 * Дозаповнити порожні поля форми (firstname, lastname, telephone, email)
	 * тим, що вже відомо: спершу з профілю залогіненого покупця, потім зі
	 * спільної бази групи за поштою/телефоном. Перевірки форм ідуть уже по
	 * дозаповнених значеннях, тому відоме поле не дає помилки «обовʼязкове».
	 */
	public function complete(array $fields, $email = '', $phone = '') {
		$customer = $this->registry->get('customer');

		$fields += array('firstname' => '', 'lastname' => '', 'telephone' => '', 'email' => '');

		if (isset($fields['telephone'])) {
			$normalized = self::normalizePhone($fields['telephone']);

			if ($normalized !== '') {
				$fields['telephone'] = $normalized;
			}
		}

		if ($customer && $customer->isLogged()) {
			foreach (array('firstname' => 'getFirstName', 'lastname' => 'getLastName', 'telephone' => 'getTelephone', 'email' => 'getEmail') as $field => $getter) {
				if (trim((string)$fields[$field]) === '' && $customer->$getter()) {
					$fields[$field] = $field === 'telephone' ? (self::normalizePhone($customer->$getter()) ?: $customer->$getter()) : $customer->$getter();
				}
			}
		}

		$email = $email ?: $fields['email'];
		$phone = $phone ?: $fields['telephone'];

		if ($this->enabled() && ($email || $phone) && (trim((string)$fields['firstname']) === '' || trim((string)$fields['lastname']) === '' || trim((string)$fields['telephone']) === '')) {
			$profile = $this->resolve($email, $phone);

			if ($profile) {
				foreach (array('firstname', 'lastname', 'telephone') as $field) {
					if (trim((string)$fields[$field]) === '' && !empty($profile[$field])) {
						$fields[$field] = $profile[$field];
					}
				}
			}
		}

		return $fields;
	}

	/** Стан єдиного профілю для кабінету: згода, у яких магазинах є акаунти. */
	public function status($customer_id) {
		return $this->cached('status', $customer_id, function () use ($customer_id) {
			$result = $this->request('GET', '/status?customer_id=' . (int)$customer_id);

			return (is_array($result) && !empty($result['data'])) ? $result['data'] : array('linked' => false, 'consent' => false, 'sites' => array());
		});
	}

	/**
	 * Профіль змінили в кабінеті — оновити в спільній базі, згоду не чіпаючи.
	 * Йде на /profile, а не /link: це свідома правка людини, тож нові дані
	 * мають затерти старі, а не «доповнити порожні».
	 */
	public function pushProfile($customer_id, array $customer) {
		if (!$this->enabled()) {
			return false;
		}

		$result = $this->request('POST', '/profile', array(
			'customer_id' => (int)$customer_id,
			'email'       => isset($customer['email']) ? (string)$customer['email'] : '',
			'telephone'   => isset($customer['telephone']) ? (string)$customer['telephone'] : '',
			'firstname'   => isset($customer['firstname']) ? (string)$customer['firstname'] : '',
			'lastname'    => isset($customer['lastname']) ? (string)$customer['lastname'] : ''
		));

		$this->forget($customer_id);

		return (bool)$result;
	}

	/** Чи знає група цю людину. Повертає профіль або false. */
	public function resolve($email, $phone = '') {
		$result = $this->request('POST', '/resolve', array('email' => (string)$email, 'phone' => (string)$phone));

		return (is_array($result) && !empty($result['data'])) ? $result['data'] : false;
	}

	/**
	 * Привʼязати локального покупця до спільного профілю (після реєстрації
	 * чи входу). Повертає профіль (імʼя, телефон, адреси з усіх магазинів).
	 */
	public function link($customer_id, array $customer, $consent = true) {
		$result = $this->request('POST', '/link', array(
			'customer_id'   => (int)$customer_id,
			'email'         => isset($customer['email']) ? (string)$customer['email'] : '',
			'telephone'     => isset($customer['telephone']) ? (string)$customer['telephone'] : '',
			'firstname'     => isset($customer['firstname']) ? (string)$customer['firstname'] : '',
			'lastname'      => isset($customer['lastname']) ? (string)$customer['lastname'] : '',
			'registered_at' => isset($customer['date_added']) ? (string)$customer['date_added'] : '',
			'last_login_at' => date('Y-m-d H:i:s'),
			'consent'       => (bool)$consent
		));

		$this->forget($customer_id);

		return (is_array($result) && !empty($result['data'])) ? $result['data'] : false;
	}

	public function unlink($customer_id) {
		$this->forget($customer_id);

		return (bool)$this->request('POST', '/unlink', array('customer_id' => (int)$customer_id));
	}

	/** Плашки замовлень з інших магазинів групи для цього покупця (кеш у сесії на 5 хв). */
	public function orders($customer_id) {
		return $this->cached('orders', $customer_id, function () use ($customer_id) {
			$result = $this->request('GET', '/orders?customer_id=' . (int)$customer_id);

			return (is_array($result) && isset($result['data']) && is_array($result['data'])) ? $result['data'] : array();
		});
	}

	/**
	 * Замовлення з інших магазинів групи, згруповані по сайтах — для вкладок
	 * у кабінеті. Свій магазин сюди не потрапляє: його замовлення малює
	 * стокова модель із власною пагінацією.
	 */
	public function ordersBySite($customer_id) {
		$sites = array();

		foreach ($this->orders($customer_id) as $order) {
			$domain = isset($order['site_domain']) ? (string)$order['site_domain'] : '';

			if ($domain === '') {
				continue;
			}

			if (!isset($sites[$domain])) {
				$sites[$domain] = array(
					// key — лише для вкладок у розмітці; для звернень до CRM
					// потрібен справжній ключ магазину, інакше перепустку
					// в сусідній магазин видати нікому
					'key'         => preg_replace('/[^a-z0-9]+/', '-', strtolower($domain)),
					'site_key'    => isset($order['site_key']) ? (string)$order['site_key'] : '',
					'name'        => isset($order['site_name']) ? $order['site_name'] : $domain,
					'domain'      => $domain,
					'badge_color' => (!empty($order['badge_color']) && preg_match('/^#[0-9a-f]{3,8}$/i', $order['badge_color'])) ? $order['badge_color'] : '',
					'orders'      => array(),
				);
			}

			$sites[$domain]['orders'][] = $order;
		}

		// найсвіжіші замовлення зверху, сайти — за кількістю замовлень
		foreach ($sites as $domain => $site) {
			usort($sites[$domain]['orders'], function ($a, $b) {
				return strcmp((string)(isset($b['date_added']) ? $b['date_added'] : ''), (string)(isset($a['date_added']) ? $a['date_added'] : ''));
			});

			$sites[$domain]['total'] = count($sites[$domain]['orders']);
		}

		uasort($sites, function ($a, $b) {
			return $b['total'] - $a['total'];
		});

		return array_values($sites);
	}

	/**
	 * Перепустка в сусідній магазин: покупець тисне «Відкрити в магазині» і
	 * потрапляє туди вже залогіненим, одразу на своє замовлення.
	 * Повертає array('url' => ...) або false.
	 */
	public function ssoLink($customer_id, $site_key, $order_id = 0) {
		if (!$this->enabled() || (int)$customer_id < 1 || $site_key === '') {
			return false;
		}

		$result = $this->request('POST', '/sso/issue', array(
			'customer_id' => (int)$customer_id,
			'site_key'    => (string)$site_key,
			'order_id'    => (int)$order_id ?: null
		));

		if (!is_array($result) || empty($result['data']['token']) || empty($result['data']['target']['base_url'])) {
			return false;
		}

		$base = rtrim($result['data']['target']['base_url'], '/');

		return array(
			'url'        => $base . '/index.php?route=account/group_login&token=' . rawurlencode($result['data']['token']),
			'expires_in' => isset($result['data']['expires_in']) ? (int)$result['data']['expires_in'] : 60
		);
	}

	/**
	 * Погасити перепустку на боці магазину, куди прийшов покупець.
	 * Повертає array('customer_id' => …, 'order_id' => …) або false.
	 */
	public function ssoConsume($token) {
		if (!$this->enabled() || !preg_match('/^[a-f0-9]{64}$/', (string)$token)) {
			return false;
		}

		$result = $this->request('POST', '/sso/consume', array('token' => (string)$token));

		if (!is_array($result) || empty($result['data']['customer_id'])) {
			return false;
		}

		return array(
			'customer_id' => (int)$result['data']['customer_id'],
			'order_id'    => isset($result['data']['order_id']) ? (int)$result['data']['order_id'] : 0
		);
	}

	public function addresses($customer_id) {
		return $this->cached('addresses', $customer_id, function () use ($customer_id) {
			$result = $this->request('GET', '/addresses?customer_id=' . (int)$customer_id);

			return (is_array($result) && isset($result['data']) && is_array($result['data'])) ? $result['data'] : array();
		});
	}

	/**
	 * Адреси з ІНШИХ магазинів групи — для адресної книги кабінету. Свої
	 * малює стокова модель, тож звідси вони прибрані, щоб не дублювались.
	 * Повертає плаский список із підписом магазину на кожній адресі.
	 */
	public function remoteAddresses($customer_id) {
		$rows = array();

		foreach ($this->addresses($customer_id) as $address) {
			if (!empty($address['own'])) {
				continue;
			}

			$city = isset($address['city']) ? trim((string)$address['city']) : '';
			$line = isset($address['address_line']) ? trim((string)$address['address_line']) : '';

			if ($city === '' && $line === '') {
				continue;
			}

			$name = trim((isset($address['firstname']) ? $address['firstname'] : '') . ' ' . (isset($address['lastname']) ? $address['lastname'] : ''));

			$rows[] = array(
				'site_key'   => isset($address['site_key']) ? (string)$address['site_key'] : '',
				'site_name'  => isset($address['site_name']) ? (string)$address['site_name'] : '',
				'name'       => $name,
				'phone'      => isset($address['phone']) ? (string)$address['phone'] : '',
				'city'       => $city,
				'carrier'    => isset($address['carrier']) ? (string)$address['carrier'] : '',
				'line'       => $line,
				'postcode'   => isset($address['postcode']) ? (string)$address['postcode'] : '',
				'is_default' => !empty($address['is_default'])
			);
		}

		return $rows;
	}

	/**
	 * Адресу створили або змінили в кабінеті — одразу в спільну базу, щоб
	 * вона з'явилась у сусідніх магазинах без очікування нічної синхронізації.
	 */
	public function pushAddress($customer_id, $address_id) {
		if (!$this->enabled() || (int)$customer_id < 1 || (int)$address_id < 1) {
			return false;
		}

		$db = $this->registry->get('db');

		$query = $db->query("SELECT a.*, c.address_id AS default_address_id FROM `" . DB_PREFIX . "address` a LEFT JOIN `" . DB_PREFIX . "customer` c ON (c.customer_id = a.customer_id) WHERE a.address_id = '" . (int)$address_id . "' AND a.customer_id = '" . (int)$customer_id . "'");

		if (!$query->num_rows) {
			return false;
		}

		$row = $query->row;

		$line = trim($row['address_1'] . ' ' . $row['address_2']);

		$result = $this->request('POST', '/addresses', array(
			'address_id'   => (int)$address_id,
			'customer_id'  => (int)$customer_id,
			'firstname'    => (string)$row['firstname'],
			'lastname'     => (string)$row['lastname'],
			'city'         => (string)$row['city'],
			'carrier'      => $this->carrierOf($line),
			'address_line' => $line,
			'postcode'     => (string)$row['postcode'],
			'is_default'   => ((int)$row['default_address_id'] === (int)$address_id)
		));

		$this->forget($customer_id);

		return (bool)$result;
	}

	/** Адресу видалили в кабінеті — прибрати і зі спільного профілю. */
	public function deleteAddress($customer_id, $address_id) {
		if (!$this->enabled() || (int)$address_id < 1) {
			return false;
		}

		$result = $this->request('DELETE', '/addresses', array('address_id' => (int)$address_id));

		$this->forget($customer_id);

		return (bool)$result;
	}

	/**
	 * Плашка замовлення в спільну базу разом зі складом — щоб у кабінеті
	 * сусіднього магазину картка розгорталась так само, як своя.
	 */
	public function pushOrder(array $order, $order_status_id) {
		if (!$this->enabled() || empty($order['order_id'])) {
			return false;
		}

		$db = $this->registry->get('db');
		$config = $this->registry->get('config');
		$url = $this->registry->get('url');

		$status = '';
		$status_query = $db->query("SELECT name FROM `" . DB_PREFIX . "order_status` WHERE order_status_id = '" . (int)$order_status_id . "' AND language_id = '" . (int)$config->get('config_language_id') . "'");

		if ($status_query->num_rows) {
			$status = $status_query->row['name'];
		}

		$total = isset($order['total']) ? (float)$order['total'] : 0;
		$currency = isset($order['currency_code']) ? $order['currency_code'] : 'UAH';
		$rate = 1;

		if (isset($order['currency_value']) && (float)$order['currency_value'] > 0 && $currency != $config->get('config_currency')) {
			$rate = (float)$order['currency_value'];
			$total = $total * $rate;
		} else {
			$currency = $config->get('config_currency') ?: 'UAH';
		}

		// Склад замовлення. `total` у order_product — це вже сума рядка
		// (ціна × кількість), тож множимо лише на курс замовлення.
		$products = $db->query("SELECT op.name, op.model, op.quantity, op.total, p.image FROM `" . DB_PREFIX . "order_product` op LEFT JOIN `" . DB_PREFIX . "product` p ON (p.product_id = op.product_id) WHERE op.order_id = '" . (int)$order['order_id'] . "' ORDER BY op.order_product_id LIMIT 200");

		$items = array();
		$items_count = 0;

		foreach ($products->rows as $product) {
			$items_count += (int)$product['quantity'];

			$items[] = array(
				'name'     => (string)$product['name'],
				'model'    => (string)$product['model'],
				'quantity' => (int)$product['quantity'],
				'total'    => round((float)$product['total'] * $rate, 2),
				'image'    => $this->thumbUrl($product['image'])
			);
		}

		return (bool)$this->request('POST', '/orders', array(
			'order_id'        => (int)$order['order_id'],
			'customer_id'     => isset($order['customer_id']) ? (int)$order['customer_id'] : 0,
			'email'           => isset($order['email']) ? (string)$order['email'] : '',
			'telephone'       => isset($order['telephone']) ? (string)$order['telephone'] : '',
			'firstname'       => isset($order['firstname']) ? (string)$order['firstname'] : '',
			'lastname'        => isset($order['lastname']) ? (string)$order['lastname'] : '',
			'date_added'      => isset($order['date_added']) ? (string)$order['date_added'] : date('Y-m-d H:i:s'),
			'total'           => round($total, 2),
			'currency'        => $currency,
			'order_status_id' => (int)$order_status_id,
			'status_name'     => $status,
			'items_count'     => $items_count,
			'order_url'       => $url ? $url->link('account/order/info', 'order_id=' . (int)$order['order_id'], true) : '',
			'items'           => $items
		));
	}

	/**
	 * Скопіювати адреси з інших магазинів у локальну адресну книгу, якщо
	 * своїх ще немає. Перша стає адресою за замовчуванням — далі чекаут
	 * підставляє її сам, як звичайну збережену адресу.
	 */
	public function importAddresses($customer_id, array $addresses) {
		$db = $this->registry->get('db');

		$own = $db->query("SELECT COUNT(*) AS total FROM `" . DB_PREFIX . "address` WHERE customer_id = '" . (int)$customer_id . "'");

		if ((int)$own->row['total'] > 0 || !$addresses) {
			return 0;
		}

		$country_query = $db->query("SELECT country_id FROM `" . DB_PREFIX . "country` WHERE iso_code_2 = 'UA' LIMIT 1");
		$country_id = $country_query->num_rows ? (int)$country_query->row['country_id'] : 220;

		$added = 0;
		$seen = array();

		foreach ($addresses as $address) {
			if (!empty($address['own'])) {
				continue;
			}

			$city = isset($address['city']) ? trim((string)$address['city']) : '';
			$line = isset($address['address_line']) ? trim((string)$address['address_line']) : '';

			if ($city === '' && $line === '') {
				continue;
			}

			$key = mb_strtolower($city . '|' . $line);

			if (isset($seen[$key])) {
				continue;
			}

			$seen[$key] = true;

			$db->query("INSERT INTO `" . DB_PREFIX . "address` SET customer_id = '" . (int)$customer_id . "', firstname = '" . $db->escape(isset($address['firstname']) ? $address['firstname'] : '') . "', lastname = '" . $db->escape(isset($address['lastname']) ? $address['lastname'] : '') . "', company = '', address_1 = '" . $db->escape($line) . "', address_2 = '', postcode = '" . $db->escape(isset($address['postcode']) ? (string)$address['postcode'] : '') . "', city = '" . $db->escape($city) . "', zone_id = '0', country_id = '" . (int)$country_id . "', custom_field = ''");

			$address_id = $db->getLastId();

			if ($added === 0) {
				$db->query("UPDATE `" . DB_PREFIX . "customer` SET address_id = '" . (int)$address_id . "' WHERE customer_id = '" . (int)$customer_id . "' AND address_id = '0'");
			}

			$added++;

			if ($added >= 5) {
				break;
			}
		}

		return $added;
	}

	/** Перевірка токена для експорт-ендпоінта (CRM тягне дані сторінками). */
	public function verifyIncomingToken($token) {
		return $this->token !== '' && is_string($token) && hash_equals($this->token, $token);
	}

	/**
	 * Головна картинка товару абсолютним URL — щоб сусідній магазин міг
	 * показати її у своєму кабінеті. Тільки основне зображення: додаткові
	 * у картці замовлення не потрібні.
	 */
	public function thumbUrl($image, $width = 100, $height = 100) {
		$image = trim((string)$image);

		if ($image === '' || !is_file(DIR_IMAGE . $image)) {
			return '';
		}

		$load = $this->registry->get('load');

		// стокова ресайз-модель дає готову мініатюру з абсолютним URL;
		// якщо вона недоступна (виклик поза каталогом) — віддаємо оригінал
		if ($load) {
			try {
				$load->model('tool/image');
				$model = $this->registry->get('model_tool_image');

				if ($model) {
					return (string)$model->resize($image, (int)$width, (int)$height);
				}
			} catch (\Exception $e) {
				// нижче — запасний варіант
			}
		}

		$base = defined('HTTPS_SERVER') ? HTTPS_SERVER : (defined('HTTP_SERVER') ? HTTP_SERVER : '');

		return $base ? $base . 'image/' . $image : '';
	}

	/** Перевізник за текстом адреси — той самий розбір, що й в експорті. */
	private function carrierOf($address) {
		$text = mb_strtolower((string)$address);

		if (strpos($text, 'нова') !== false || strpos($text, 'нової') !== false || strpos($text, 'nova') !== false) {
			return 'novaposhta';
		}

		if (strpos($text, 'укрпошт') !== false || strpos($text, 'ukrposhta') !== false) {
			return 'ukrposhta';
		}

		if (strpos($text, 'meest') !== false || strpos($text, 'міст') !== false) {
			return 'meest';
		}

		return null;
	}

	private function cached($kind, $customer_id, $loader) {
		if (!$this->enabled() || (int)$customer_id < 1) {
			return array();
		}

		$session = $this->registry->get('session');
		$key = $kind . ':' . (int)$customer_id;

		if (isset($session->data['group_cache'][$key]) && $session->data['group_cache'][$key]['until'] > time()) {
			return $session->data['group_cache'][$key]['data'];
		}

		$data = $loader();

		$session->data['group_cache'][$key] = array('until' => time() + 300, 'data' => $data);

		return $data;
	}

	private function forget($customer_id) {
		$session = $this->registry->get('session');

		unset($session->data['group_cache']['orders:' . (int)$customer_id], $session->data['group_cache']['addresses:' . (int)$customer_id], $session->data['group_cache']['status:' . (int)$customer_id]);
	}

	private function request($method, $path, array $body = array()) {
		if (!$this->enabled()) {
			return false;
		}

		$ch = curl_init($this->url . $path);

		$headers = array(
			'Accept: application/json',
			'Authorization: Bearer ' . $this->token
		);

		if ($method === 'POST' || $method === 'DELETE') {
			$headers[] = 'Content-Type: application/json';
			curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
			curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
		}

		curl_setopt_array($ch, array(
			CURLOPT_RETURNTRANSFER => true,
			CURLOPT_HTTPHEADER     => $headers,
			CURLOPT_CONNECTTIMEOUT => 2,
			CURLOPT_TIMEOUT        => $this->timeout,
			CURLOPT_SSL_VERIFYPEER => !$this->insecure,
			CURLOPT_SSL_VERIFYHOST => $this->insecure ? 0 : 2
		));

		$raw = curl_exec($ch);
		$code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
		$error = curl_error($ch);

		curl_close($ch);

		if ($raw === false || $code < 200 || $code >= 300) {
			$log = $this->registry->get('log');

			if ($log) {
				$log->write('group: ' . $method . ' ' . $path . ' -> ' . ($raw === false ? $error : 'HTTP ' . $code));
			}

			return false;
		}

		$json = json_decode($raw, true);

		return is_array($json) ? $json : false;
	}
}
