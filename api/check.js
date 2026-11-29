export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'Не найден ключ GEMINI_API_KEY в настройках Vercel' });
    }

    const { images, measurements } = req.body || {};
    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'Не переданы фотографии' });
    }

    const imgDataUrl = images[0];
    const base64Data = String(imgDataUrl).includes(',')
      ? String(imgDataUrl).split(',')[1]
      : String(imgDataUrl);

    const shortPrompt = `Оцени фото и замеры по СП РК 3.06-101-2012 (пандус, поручни, дверь, порог, лестница, лифт, санузел). Данные: ${measurements || 'нет'}. Верни строго JSON-массив из 3-5 элементов: [{"element":"...","status":"violation|ok|check","seen":"...","norm_id":"...","norm_quote":"...","fix":"..."}]`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const apiRes = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { text: shortPrompt },
            { inlineData: { mimeType: 'image/jpeg', data: base64Data } }
          ]
        }],
        generationConfig: {
          responseMimeType: 'application/json'
        }
      })
    });

    const rawText = await apiRes.text();
    const raw = JSON.parse(rawText);

    if (!apiRes.ok) {
      return res.status(apiRes.status).json({ error: raw?.error?.message || 'Ошибка ответа от сервиса проверки' });
    }

    const modelText = raw?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleanJson = modelText.replace(/```json|```/g, '').trim();
    const items = JSON.parse(cleanJson);

    return res.status(200).json({ items: Array.isArray(items) ? items : [items] });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Внутренняя ошибка при проверке' });
  }
}
