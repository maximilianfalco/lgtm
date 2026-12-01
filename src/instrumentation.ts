import { posthogLogExport, reportExportErrors } from '@/log/otel';

export async function register() {
  const exportTo = posthogLogExport({ key: process.env.NEXT_PUBLIC_POSTHOG_KEY, host: process.env.NEXT_PUBLIC_POSTHOG_HOST });
  if (!exportTo || process.env.NEXT_RUNTIME !== 'nodejs') return;
  const [{ registerOTel }, { BatchLogRecordProcessor }, { OTLPLogExporter }] = await Promise.all([
    import('@vercel/otel'),
    import('@opentelemetry/sdk-logs'),
    import('@opentelemetry/exporter-logs-otlp-http'),
  ]);
  registerOTel({
    serviceName: 'lgtm',
    spanProcessors: [],
    logRecordProcessors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter(exportTo) })],
  });
  reportExportErrors();
}
