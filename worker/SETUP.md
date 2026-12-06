# Setting up the Worker (about 15 minutes)

The web page can't hold your OpenRouter key, because everything on GitHub Pages is public. This Cloudflare Worker holds the key instead. The page sends syllabus text to the Worker, the Worker calls OpenRouter, and the key never leaves Cloudflare.

Cloudflare's and OpenRouter's menus change from time to time, so a button may have a slightly different name than below.

## 1. Get an OpenRouter key

1. Check your class cube first: you may already have a class key.
2. Otherwise, sign in at openrouter.ai, add a few dollars of credit, open **Keys**, and create a key.
3. **Set a credit limit on the key** (for example $2). Your app's link is public, so this caps what anyone can spend.
4. Copy the key (it starts with `sk-or-v1-`). Keep it somewhere private for the next 10 minutes. Don't paste it into a chat or a file in this repo.
5. On OpenRouter's **Models** page, search for "Claude Haiku" and note the exact model name (for example `anthropic/claude-haiku-5.5`).

## 2. Create the Worker

1. Sign up for a free account at dash.cloudflare.com.
2. Go to **Workers & Pages**, then **Create**, then **Create Worker** (start from "Hello World").
3. Name it `due-diligence` and press **Deploy**.
4. Press **Edit code**. Delete everything in the editor, paste in the whole of `worker/worker.js` from this repo, and press **Deploy**.

## 3. Add the key as a secret

1. Go back to the Worker's page, then **Settings**, then **Variables and Secrets**.
2. Press **Add**. Type: **Secret**. Name: `OPENROUTER_API_KEY`. Value: your key. Save and deploy.
3. Only if the model name from step 1.5 is different from `anthropic/claude-haiku-5.5`: press **Add** again. Type: **Text**. Name: `MODEL`. Value: the model name.

## 4. Check it works

1. Copy the Worker's address from its page. It looks like `https://due-diligence.YOUR-NAME.workers.dev`.
2. Open that address in your browser. You should see:
   `{"ok":true,"key_is_set":true,"model":"anthropic/claude-haiku-5.5"}`
   If `key_is_set` is `false`, step 3 didn't save.
3. Send the Worker's address to Claude. The address isn't secret; the key is.

## Never

- Never put the key in `worker.js`, the web page, or any other file on GitHub.
- If the key ever ends up somewhere public, delete it on OpenRouter's Keys page and make a new one.
