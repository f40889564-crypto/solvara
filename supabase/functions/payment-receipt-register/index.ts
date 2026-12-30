import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

async function sha256(data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = request.headers.get('Authorization')
    if (!authHeader) throw new Error('missing_authorization')

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: authData, error: authError } = await userClient.auth.getUser()
    if (authError || !authData.user) throw new Error('invalid_user')

    const body = await request.json()
    const requestId = String(body.requestId ?? '')
    const storagePath = String(body.storagePath ?? '')
    const mimeType = String(body.mimeType ?? '')
    const sizeBytes = Number(body.sizeBytes)

    if (!requestId || !storagePath || !mimeType || !Number.isFinite(sizeBytes)) {
      throw new Error('invalid_request')
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
      throw new Error('invalid_receipt_type')
    }
    if (sizeBytes <= 0 || sizeBytes > 5 * 1024 * 1024) {
      throw new Error('invalid_receipt_size')
    }

    const serviceClient = createClient(supabaseUrl, serviceKey)
    const { data: requestRow, error: requestError } = await serviceClient
      .from('payment_requests')
      .select('id,payer_id,status')
      .eq('id', requestId)
      .maybeSingle()
    if (requestError || !requestRow) throw new Error('payment_request_not_found')
    if (requestRow.payer_id !== authData.user.id) throw new Error('not_payment_owner')
    if (requestRow.status !== 'pending') throw new Error('payment_not_pending')

    const expectedPrefix = `${authData.user.id}/${requestId}/`
    if (!storagePath.startsWith(expectedPrefix)) throw new Error('invalid_receipt_path')

    const { data: objectData, error: downloadError } = await serviceClient.storage
      .from('payment_receipts')
      .download(storagePath)
    if (downloadError || !objectData) throw new Error('receipt_download_failed')

    const bytes = new Uint8Array(await objectData.arrayBuffer())
    if (bytes.byteLength !== sizeBytes) throw new Error('invalid_receipt_size')
    const hash = await sha256(bytes)

    const { data: receiptId, error: registerError } = await userClient.rpc(
      'register_payment_receipt',
      {
        p_request_id: requestId,
        p_storage_path: storagePath,
        p_mime_type: mimeType,
        p_size_bytes: bytes.byteLength,
        p_sha256: hash,
      },
    )
    if (registerError) throw new Error(registerError.message)

    return new Response(JSON.stringify({ receiptId, hash }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'internal_error' }),
      {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  }
})
