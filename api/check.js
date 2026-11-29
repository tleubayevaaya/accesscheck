export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);

  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      clearTimeout(timer);
      return res.status(500).json({ error: 'Не найден ключ GEMINI_API_KEY в настройках Vercel' });
    }

    const { images, measurements, prompt } = req.body || {};
    if (!Array.isArray(images) || images.length === 0) {
      clearTimeout(timer);
      return res.status(400).json({ error: 'Не переданы фотографии' });
    }

    const parts = [
      { text: `${prompt}\n\nОтвечай коротко и строго в JSON-массиве. Данные: ${measurements || 'не указаны'}` }
    ];

    for (const imgDataUrl of images.slice(0, 2)) {
      const base64Data = String(imgDataUrl).includes(',')
        ? String(imgDataUrl).split(',')[1]
        : String(imgDataUrl);
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: base64Data
        }
      });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const apiRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json'
        }
      })
    });

    clearTimeout(timer);

    const rawText = await apiRes.text();
    let raw;
    try {
      raw = JSON.parse(rawText);
    } catch {
      return res.status(502).json({ error: 'Сервер ИИ вернул некорректный ответ. Нажмите «Проверить по нормам» ещё раз.' });
    }

    if (!apiRes.ok) {
      const msg = raw?.error?.message || 'Ошибка ответа от сервиса проверки';
      return res.status(apiRes.status).json({ error: msg });
    }

    const modelText = raw?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleanJson = modelText.replace(/```json|```/g, '').trim();

    let items;
    try {
      items = JSON.parse(cleanJson);
    } catch {
      items = [{
        element: 'Результат анализа',
        status: 'check',
        seen: cleanJson.slice(0, 400) || 'Ответ получен в текстовом виде',
        norm_id: '',
        norm_quote: '',
        fix: 'Сверьте замеренные параметры вручную с пунктами СП РК 3.06-101-2012.'
      }];
    }

    return res.status(200).json({ items: Array.isArray(items) ? items : [items] });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      return res.status(504).json({ error: 'Превышено время ожидания ответа (8,5 сек). Попробуйте загрузить 1 фото и повторить проверку.' });
    }
    return res.status(500).json({ error: err?.message || 'Внутренняя ошибка при проверке' });
  }
}
