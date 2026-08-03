#include <stdint.h>
#include <string.h>
#include "cayennelpp.h"

static int16_t to_lpp(int32_t v)
{
    if (v > 32767) return 32767;
    if (v < -32768) return -32768;
    return (int16_t)v;
}

static void put_channel(uint8_t *buf, size_t *pos, size_t max_len,
                        uint8_t channel, int16_t value)
{
    if (*pos + 4 > max_len) return;
    buf[(*pos)++] = channel;
    buf[(*pos)++] = 0x02; /* CayenneLPP analog input, 0.01 resolution */
    buf[(*pos)++] = (uint8_t)(value >> 8);
    buf[(*pos)++] = (uint8_t)(value & 0xFF);
}

size_t cayennelpp_encode(uint8_t *buf, size_t max_len, const meter_data_t *data)
{
    size_t pos = 0;
    if (!buf || !data || !data->valid) return 0;

    /* Ch1: Voltage (0.01V) */
    put_channel(buf, &pos, max_len, 1, to_lpp((int32_t)(data->voltage * 100)));
    /* Ch2: Current (0.01A) */
    put_channel(buf, &pos, max_len, 2, to_lpp((int32_t)(data->current * 10)));
    /* Ch3: Active Power (0.01kW) */
    put_channel(buf, &pos, max_len, 3, to_lpp((int32_t)(data->active_power * 10)));
    /* Ch4: Frequency (0.01Hz) */
    put_channel(buf, &pos, max_len, 4, to_lpp((int32_t)(data->frequency * 100)));
    /* Ch5: Power Factor (0.01) */
    put_channel(buf, &pos, max_len, 5, to_lpp((int32_t)(data->power_factor * 100)));
    /* Ch6: Total Energy (0.1kWh) */
    put_channel(buf, &pos, max_len, 6, to_lpp((int32_t)(data->energy * 10)));
    /* Ch7: Reactive Power (0.01kVAr) */
    put_channel(buf, &pos, max_len, 7, to_lpp((int32_t)(data->reactive_power * 10)));
    /* Ch8: Meter health (failed register count, 0.01) */
    put_channel(buf, &pos, max_len, 8, to_lpp((int32_t)data->failed_registers * 100));

    return pos;
}
