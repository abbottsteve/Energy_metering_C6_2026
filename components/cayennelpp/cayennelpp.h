#pragma once

#include <stdint.h>
#include <stddef.h>
#include "meter_types.h"

size_t cayennelpp_encode(uint8_t *buf, size_t max_len, const meter_data_t *data);
