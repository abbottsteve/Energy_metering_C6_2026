#pragma once

#include "common.h"

esp_err_t lorawan_task_init(void);
void lorawan_task(void *pvParameters);
