import { GoogleGenAI } from '@google/genai';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Метод не поддерживается' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'Не настроен ключ GEMINI_API_KEY на сервере' });
    }

    const { images, measurements, prompt } = req.body;
    const ai = new GoogleGenAI({ apiKey });

    const parts = [
      { text: `${prompt}\n\nДанные от пользователя: ${measurements}` }
    ];

    for (const imgDataUrl of images) {
      const base64Data = imgDataUrl.split(',')[1];
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: base64Data
        }
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json'
      }
    });

    const cleanJson = response.text.replace(/```json|```/g, '').trim();
    const items = JSON.parse(cleanJson);

    return res.status(200).json({ items });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Не удалось обработать фото: ' + error.message });
  }
}
