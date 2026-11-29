export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'Не найден ключ GEMINI_API_KEY в настройках Vercel' });
    }

    const { images, measurements, prompt } = req.body || {};
    if (!Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'Не переданы фотографии' });
    }

    const parts = [
      { text: `${prompt}\n\nОтвечай максимально кратко. Данные: ${measurements || 'нет'}` }
    ];

    for (const imgDataUrl of images) {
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
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 }
        }
      })
    });

    clearTimeout(timeout);
    const raw = await apiRes.json();
    if (!apiRes.ok) {
      const msg = raw?.error?.message || 'Ошибка ответа от Gemini API';
      return res.status(apiRes.status).json({ error: msg });
    }

    const text = raw?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleanJson = text.replace(/```json|```/g, '').trim();
    const items = JSON.parse(cleanJson);

    return res.status(200).json({ items: Array.isArray(items) ? items : [items] });
  } catch (error) {
    clearTimeout(timeout);
    if (error.name === 'AbortError') {
      return res.status(504).json({ error: 'Сервер ИИ думал дольше 9 секунд. Попробуйте загрузить 1 фото поменьше и нажать ещё раз.' });
    }
    return res.status(500).json({ error: error.message || 'Внутренняя ошибка сервера' });
  }
}
