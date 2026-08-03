#pragma once

#include "common.h"

esp_err_t lorawan_task_init(void);
void lorawan_task(void *pvParameters);
esp_err_t rak3172_send_cmd(const char *cmd, char *response, size_t max_len, uint32_t timeout_ms);
esp_err_t rak3172_join(void);
esp_err_t rak3172_send_data(const uint8_t *data, size_t len, bool confirmed);