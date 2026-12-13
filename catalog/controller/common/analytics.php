<?php
/**
 * Спільний <head>-сніпет аналітики для всіх сторінок лендінгу (головна, чекаут, юридичні, успіх):
 * ID GA4/Ads/GTM читаються з налаштувань (Design → SEO: config_analytics_*), у шаблон не зашиті.
 * Consent Mode v2: default = denied, збережена згода застосовується ДО gtag('config'),
 * подальше оновлення робить банер кукі (hydrophob.js).
 */
class ControllerCommonAnalytics extends Controller {
	public function index() {
		$ga4 = trim((string)$this->config->get('config_analytics_ga4'));

		$data['analytics'] = array(
			'gtm'      => trim((string)$this->config->get('config_analytics_gtm')),
			'mode'     => $ga4 !== '' ? 'production' : 'test',
			'ga4'      => $ga4,
			'ads'      => trim((string)$this->config->get('config_analytics_ads')),
			'adsLabel' => trim((string)$this->config->get('config_analytics_ads_label')),
		);

		return $this->load->view('common/analytics', $data);
	}
}
