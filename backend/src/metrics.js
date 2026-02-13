const { metrics } = require('./db');

/**
 * Prometheus-style metrics endpoint.
 */
function metricsHandler(req, res) {
    const lines = [];

    lines.push('# HELP stores_created_total Total number of stores created');
    lines.push('# TYPE stores_created_total counter');
    lines.push(`stores_created_total ${metrics.storesCreatedTotal}`);

    lines.push('# HELP provisioning_failures_total Total number of provisioning failures');
    lines.push('# TYPE provisioning_failures_total counter');
    lines.push(`provisioning_failures_total ${metrics.provisioningFailuresTotal}`);

    lines.push('# HELP stores_deleted_total Total number of stores deleted');
    lines.push('# TYPE stores_deleted_total counter');
    lines.push(`stores_deleted_total ${metrics.storesDeletedTotal}`);

    if (metrics.provisioningTimeSamples.length > 0) {
        const samples = metrics.provisioningTimeSamples;
        const sum = samples.reduce((a, b) => a + b, 0);
        const avg = sum / samples.length;
        const max = Math.max(...samples);
        const min = Math.min(...samples);

        lines.push('# HELP provisioning_time_seconds Time to provision a store');
        lines.push('# TYPE provisioning_time_seconds summary');
        lines.push(`provisioning_time_seconds_sum ${sum.toFixed(2)}`);
        lines.push(`provisioning_time_seconds_count ${samples.length}`);
        lines.push(`provisioning_time_seconds_avg ${avg.toFixed(2)}`);
        lines.push(`provisioning_time_seconds_min ${min.toFixed(2)}`);
        lines.push(`provisioning_time_seconds_max ${max.toFixed(2)}`);
    }

    res.set('Content-Type', 'text/plain; charset=utf-8');
    res.send(lines.join('\n') + '\n');
}

module.exports = { metricsHandler };
