<?php
/**
 * Секція "callback" (зворотний дзвінок / форма ліда) головної сторінки — content_top модуль.
 * Тексти: oc_setting (module_hydrophob_callback_*), фолбек — data/strings.json -> callback.*.
 * Відправка форми — ajax на common/lead/send (лист на config_email або на email модуля).
 */
class ControllerExtensionModuleHydrophobCallback extends Controller {
	private $code = 'module_hydrophob_callback';

	public function index($setting = array()) {
		$this->load->language('extension/module/hydrophob_callback');

		$lang_id = (int)$this->config->get('config_language_id');
		$strings = $this->readJson('data/strings.json');
		$c = $strings['callback'] ?? array();

		$data['title']        = $this->localized('title', $lang_id, $c['title'] ?? array());
		$data['descr']        = $this->localized('descr', $lang_id, $c['descr'] ?? array());
		$data['button']       = $this->localized('button', $lang_id, $c['button'] ?? array());
		$data['consent_html'] = $this->localized('consent_html', $lang_id, $c['consentHtml'] ?? array());

		// плейсхолдери/повідомлення — лише з мовних файлів + strings.json (data-i18n)
		foreach (array('name_placeholder', 'phone_placeholder', 'phone_country', 'success', 'error', 'fab') as $key) {
			$data['text_' . $key] = $this->language->get('text_' . $key);
		}

		$env = $this->readEnv('.env');
		$data['default_phone_country'] = $env['DEFAULT_PHONE_COUNTRY'] ?? 'UA';
		$data['lead_url'] = $this->url->link('common/lead/send', '', true);
		$data['privacy_url'] = 'privacy';

		return $this->load->view('extension/module/hydrophob_callback', $data);
	}

	private function localized($field, $language_id, $legacy_fallback) {
		$values = $this->config->get($this->code . '_' . $field);
		if (is_array($values) && isset($values[$language_id]) && $values[$language_id] !== '') {
			// адмінка зберігає значення екранованими — HTML-поля повертаємо живими тегами
			return html_entity_decode($values[$language_id], ENT_QUOTES, 'UTF-8');
		}

		$key = $this->legacyLangKey();
		if (is_array($legacy_fallback) && !empty($legacy_fallback[$key])) {
			return $legacy_fallback[$key];
		}

		return $legacy_fallback['UA'] ?? '';
	}

	private function legacyLangKey() {
		$code = $this->session->data['language'] ?? 'uk-ua';
		if ($code === 'ru-ru') {
			return 'RU';
		}
		if ($code === 'en-gb') {
			return 'EN';
		}
		return 'UA';
	}

	private function readJson($relativePath) {
		$file = DIR_APPLICATION . '../' . $relativePath;
		if (!is_file($file)) {
			return array();
		}
		$data = json_decode(file_get_contents($file), true);
		return is_array($data) ? $data : array();
	}

	private function readEnv($relativePath) {
		$file = DIR_APPLICATION . '../' . $relativePath;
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
}
