# Shorts bot (100% free)

Each run: reads past performance -> Gemini plans the next Short -> edge-tts voice ->
Pexels footage -> FFmpeg assembly with burned-in captions -> YouTube upload -> history saved.

## Setup (one time, ~20 min)

1. **Gemini key**: https://aistudio.google.com/apikey -> secret `GEMINI_API_KEY`
2. **Pexels key**: https://www.pexels.com/api/ -> secret `PEXELS_API_KEY`
3. **YouTube OAuth**
   - console.cloud.google.com -> new project -> enable *YouTube Data API v3* and *YouTube Analytics API*
   - OAuth consent screen: External. **Publish the app to "In production"**
     (in "Testing" mode the refresh token dies after 7 days).
   - Credentials -> Create OAuth client ID -> *Desktop app* -> download as `client_secret.json`
   - `pip install -r requirements.txt && python get_token.py`, sign in with the channel's account,
     click through the "unverified app" warning. Save the 3 printed values as secrets
     `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`.
4. Push this folder to a GitHub repo (public = unlimited free minutes). Never commit `client_secret.json`.
5. Edit `config.json` (niche, voice). Actions tab -> *shorts* -> Run workflow to test.

## Going public
Uploads from unaudited API projects are forced private. Submit the YouTube API Services
compliance audit form (free). Until approved, review videos in Studio and publish manually.
Then set `PRIVACY: public` in the workflow.

## Notes
- Analytics for private videos are ~0, so the feedback loop only becomes meaningful once videos are public.
- Voices: run `edge-tts --list-voices` to pick another.
- Gemini model can be changed via env `GEMINI_MODEL`.
