#pragma once

#include "common.h"

esp_err_t meter_task_init(void);
void meter_task(void *pvParameters);
esp_err_t read_meter_registers(meter_data_t *data);