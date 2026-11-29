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

    const imgDataUrl = images[0];
    const base64Data = String(imgDataUrl).includes(',')
      ? String(imgDataUrl).split(',')[1]
      : String(imgDataUrl);

    const parts = [
      { text: `${prompt}\n\nОтвечай коротко и строго в JSON-массиве. Данные: ${measurements || 'не указаны'}` },
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: base64Data
        }
      }
    ];

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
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
    const raw = JSON.parse(rawText);

    if (!apiRes.ok) {
      return res.status(apiRes.status).json({ error: raw?.error?.message || 'Ошибка ответа от сервиса проверки' });
    }

    const modelText = raw?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleanJson = modelText.replace(/```json|```/g, '').trim();
    const items = JSON.parse(cleanJson);

    return res.status(200).json({ items: Array.isArray(items) ? items : [items] });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      return res.status(504).json({ error: 'Сервер ИИ не успел ответить за 8,5 сек. Попробуйте ещё раз.' });
    }
    return res.status(500).json({ error: err?.message || 'Внутренняя ошибка при проверке' });
  }
}
