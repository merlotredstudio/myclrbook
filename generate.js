// api/generate.js - Vercel Serverless Function
export default async function handler(req, res) {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

    // Handle preflight
    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const REPLICATE_API_KEY = process.env.REPLICATE_API_KEY || 'r8_8l6KV2TYl1oG70JCdjNnKyVsXRSmsMU3zoMQl';

    try {
        const { prompt, isColored } = req.body;

        const fullPrompt = isColored 
            ? `children's book illustration style, vibrant colors, cartoon art, ${prompt}, happy engaging scene, storybook quality, illustrated not photo, child not looking at camera`
            : `coloring book page, simple black outlines on white, line art, ${prompt}, no shading, clean lines for coloring, child not looking at camera`;

        const negativePrompt = "photo, photograph, realistic, looking at camera, facing camera, selfie, text, watermark, blurry, low quality";

        console.log('Creating prediction...');

        // Create prediction
        const createResponse = await fetch('https://api.replicate.com/v1/predictions', {
            method: 'POST',
            headers: {
                'Authorization': `Token ${REPLICATE_API_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                version: "39ed52f2a78e934b3ba6e2a89f5b1c712de7dfea535525255b1aa35c5565e08b",
                input: {
                    prompt: fullPrompt,
                    negative_prompt: negativePrompt,
                    width: 1024,
                    height: 1024,
                    num_inference_steps: 25,
                    guidance_scale: 7.5,
                    scheduler: "K_EULER"
                }
            })
        });

        if (!createResponse.ok) {
            const errorText = await createResponse.text();
            throw new Error(`API Error: ${createResponse.status} - ${errorText}`);
        }

        let prediction = await createResponse.json();
        console.log('Prediction created:', prediction.id);

        // Poll for completion
        let attempts = 0;
        const maxAttempts = 60; // 60 seconds for Vercel function timeout

        while (prediction.status !== 'succeeded' && prediction.status !== 'failed' && attempts < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, 1500));
            attempts++;

            const statusResponse = await fetch(`https://api.replicate.com/v1/predictions/${prediction.id}`, {
                headers: {
                    'Authorization': `Token ${REPLICATE_API_KEY}`,
                }
            });

            prediction = await statusResponse.json();
            console.log(`Attempt ${attempts}: Status = ${prediction.status}`);

            if (prediction.status === 'failed') {
                throw new Error(prediction.error || 'Image generation failed');
            }
        }

        if (prediction.status !== 'succeeded') {
            throw new Error('Generation timed out');
        }

        if (prediction.output && prediction.output.length > 0) {
            return res.status(200).json({ success: true, imageUrl: prediction.output[0] });
        } else {
            return res.status(500).json({ success: false, error: 'No image generated' });
        }

    } catch (error) {
        console.error('Error:', error);
        return res.status(500).json({ success: false, error: error.message });
    }
}
