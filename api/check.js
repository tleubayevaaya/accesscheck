export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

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
    let lastError = 'Сервер ИИ временно перегружен';

    for (let attempt = 1; attempt <= 3; attempt++) {
      const apiRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json'
          }
        })
      });

      const raw = await apiRes.json();
      if (apiRes.ok) {
        const text = raw?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const cleanJson = text.replace(/```json|```/g, '').trim();
        const items = JSON.parse(cleanJson);
        return res.status(200).json({ items: Array.isArray(items) ? items : [items] });
      }

      lastError = raw?.error?.message || lastError;
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 1200));
      }
    }

    return res.status(503).json({ error: `${lastError}. Подождите 10 секунд и нажмите «Проверить по нормам» ещё раз.` });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Внутренняя ошибка сервера' });
  }
}
