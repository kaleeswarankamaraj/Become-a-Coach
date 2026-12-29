# Be Your Own Coach First

Landing page for the ₹99 live webinar on Saturday, 9 January 2027.

## Front end

The page is in `public/`, with no build step. Open `public/index.html` in a browser to view it.

`SETTINGS`, near the end of `public/index.html`, holds everything that changes:

- `time`, `language`, `refund`, `calendar`: sample details until the real ones are confirmed
- `paymentLink`: the ₹99 payment page; while empty, people pay through WhatsApp
- `saveTo`: where registrations are sent; while empty, the form is a preview and saves nothing
- `sample`: set to `false` when the details are final, and delete the `noindex` line near the top

The form sends JSON: `name`, `phone` (like `+919876543210`), `email`, `coach` (`myself`, `others` or `both`), `updates` (true or false) and `website` (a hidden trap for spam bots, always empty for people).

## Back end

Not built yet. The plan is Cloudflare Workers with a D1 database.
