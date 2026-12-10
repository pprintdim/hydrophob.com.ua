<?php
/**
 * Єдиний ajax-ендпоінт форм-лідів лендінга (порт патерна hydrophob.net/common/lead):
 * форма каже свій тип полем "form", решта (поля, обовʼязковість, тема листа) описана в $forms.
 * Лист — на config_email (або на email модуля) через model/tool/lead, заявка дублюється в oc_lead.
 * Відповідь — спільний контракт групи: {success, error:"<текст>", errors:{<поле>:<текст>}}.
 */
class ControllerCommonLead extends Controller {
	private $forms = array(
		'callback' => array(
			'fields'   => array('name', 'phone'),
			'required' => array('name', 'phone'),
			'consent'  => true,
			'to'       => 'module_hydrophob_callback_email'
		),
		'quick_order' => array(
			'fields'   => array('name', 'phone', 'product'),
			'required' => array('name', 'phone', 'product'),
			'consent'  => true,
			'to'       => 'module_hydrophob_callback_email'
		)
	);

	public function send() {
		$this->load->language('common/lead');

		$json = array();

		$type = isset($this->request->post['form']) ? (string)$this->request->post['form'] : '';

		if ($this->request->server['REQUEST_METHOD'] != 'POST' || !isset($this->forms[$type])) {
			$json['error']['warning'] = $this->language->get('error_form');
		} elseif (!empty($this->request->post['website'])) {
			// honeypot: боти заповнюють приховане поле — відповідаємо "успіх", нічого не шлемо
			$json['success'] = true;
		} elseif (isset($this->session->data['lead_sent']) && (time() - (int)$this->session->data['lead_sent']) < 20) {
			$json['error']['warning'] = $this->language->get('error_too_often');
		} else {
			$form = $this->forms[$type];

			$values = array();

			foreach ($form['fields'] as $field) {
				$values[$field] = isset($this->request->post[$field]) ? trim((string)$this->request->post[$field]) : '';
			}

			if (isset($values['phone'])) {
				$values['phone'] = $this->normalizePhone($values['phone']);
			}

			$error = $this->validate($form, $values);

			// «Купити в один клік»: товар перевіряємо за каталогом, у лист іде назва й ціна з БД, а не з форми
			if (!$error && $type == 'quick_order') {
				$values['product'] = $this->quickOrderProduct($values['product']);

				if ($values['product'] === '') {
					$error['common'] = $this->language->get('error_product');
				}
			}

			if ($error) {
				$json['error'] = $error;
			} else {
				$this->load->model('tool/lead');

				$fields = array();

				foreach ($values as $field => $value) {
					$fields[$this->language->get('entry_' . $field)] = $value;
				}

				$fields[$this->language->get('entry_language')] = $this->session->data['language'] ?? '';
				$fields[$this->language->get('entry_page')] = isset($this->request->server['HTTP_REFERER']) ? (string)$this->request->server['HTTP_REFERER'] : '';

				$subject = sprintf($this->language->get('subject_' . $type), $values['name']);

				$this->model_tool_lead->store($type, $values, $subject);

				$sent = $this->model_tool_lead->send(
					$subject,
					$fields,
					'',
					!empty($form['to']) ? (string)$this->config->get($form['to']) : ''
				);

				if ($sent) {
					$this->session->data['lead_sent'] = time();
					$json['success'] = true;
				} else {
					$json['error']['warning'] = $this->language->get('error_send');
				}
			}
		}

		$this->response->addHeader('Content-Type: application/json');
		// спільна форма відповіді для всіх ajax-форм групи
		$this->load->library('group');
		$this->response->setOutput(json_encode(Group::formJson($json)));
	}

	// Запасна нормалізація до +380…: маска intl-tel-input шле повний міжнародний номер,
	// а сюди можуть прийти й старі формати (0XXXXXXXXX, XXXXXXXXX, 380XXXXXXXXX).
	private function normalizePhone($phone) {
		$digits = preg_replace('/\D+/', '', (string)$phone);

		if ($digits === '') {
			return '';
		}

		if (strlen($digits) == 10 && $digits[0] == '0') {
			$digits = '38' . $digits;
		} elseif (strlen($digits) == 9) {
			$digits = '380' . $digits;
		}

		return '+' . $digits;
	}

	private function quickOrderProduct($model) {
		$this->load->model('catalog/product');

		foreach ($this->model_catalog_product->getProducts(array('filter_status' => 1)) as $product) {
			if ($product['status'] && (string)$product['model'] === $model) {
				return $product['name'] . ' (' . $model . '), ' . (float)$product['price'] . ' грн';
			}
		}

		return '';
	}

	private function validate($form, $values) {
		$error = array();

		foreach ($form['required'] as $field) {
			if ($values[$field] === '') {
				$error[$field] = $this->language->get('error_' . $field);
			}
		}

		if (!isset($error['name']) && (utf8_strlen($values['name']) < 2 || utf8_strlen($values['name']) > 64)) {
			$error['name'] = $this->language->get('error_name');
		}

		if (isset($values['phone']) && !isset($error['phone'])) {
			$digits = preg_replace('/\D/', '', $values['phone']);
			if (strlen($digits) < 10 || strlen($digits) > 15) {
				$error['phone'] = $this->language->get('error_phone');
			}
		}

		if (!empty($form['consent']) && empty($this->request->post['consent'])) {
			$error['consent'] = $this->language->get('error_consent');
		}

		return $error;
	}
}
