// Diagnóstico temporário: mostra SE as chaves chegaram na Vercel (sem revelar os valores)
// Abre: https://www.mestresdatattoo.com/api/uft-diag?t=uftdiag2026
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.query.t !== 'uftdiag2026') return res.status(404).json({ error: 'not found' });

  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const url = process.env.SUPABASE_URL || '';
  const asaasKey = process.env.ASAAS_API_KEY || '';
  const cust = process.env.ASAAS_CUSTOMER_ID || '';
  const doc = process.env.ASAAS_CUSTOMER_DOC || '';
  const anon = process.env.VITE_SUPABASE_ANON_KEY || '';

  return res.json({
    deploy: {
      env: process.env.VERCEL_ENV || null,
      commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null,
      branch: process.env.VERCEL_GIT_COMMIT_REF || null,
    },
    supabase: {
      serviceKey: !!svc,
      serviceKeyLen: svc.length,
      serviceKeyPrefix: svc.slice(0, 12),
      looksJwt: svc.startsWith('eyJ'),
      looksSecret: svc.startsWith('sb_secret'),
      looksPublishable: svc.startsWith('sb_publishable'),
      sameAsAnon: !!svc && svc === anon,
      urlEnv: url ? 'definida' : 'usando a do codigo',
    },
    asaas: {
      apiKey: !!asaasKey,
      apiKeyLen: asaasKey.length,
      customerId: !!cust,
      customerDoc: !!doc,
      customerDocLen: doc.length,
    },
    pronto: !!svc && !!asaasKey && (!!cust || !!doc),
  });
}
