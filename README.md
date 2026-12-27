<div align="center">
<img src="docs/banner.svg" alt="ManVtee Pictures — photography booking site and admin dashboard. JavaScript, Supabase, EmailJS." width="100%">
</div>

**ManVtee Pictures** is the website and back office for a Durban photography business. Clients browse the portfolio, check availability and book a shoot. The photographer runs everything else from a private admin dashboard: bookings, calendar, clients, payments and delivering the finished galleries.

No framework and no build step: plain HTML, CSS and JavaScript on the front, Supabase behind it.

## For clients

| Page | What it does |
| :-- | :-- |
| `index.html` | Home with featured work |
| `services.html` | Packages on offer |
| `portfolio.html` / `gallery.html` | Work and client galleries |
| `availability.html` | See open dates |
| `book.html` | Request a booking |
| `contact.html` | Send a message |
| `about.html` | About the studio |

There's also a rule-based chat assistant (`chatbot.js`) that answers common questions about services, pricing and booking. It matches keywords; it isn't an AI model.

## For the photographer (admin)

Login-protected pages under `frontend/admin/`:

- **Dashboard** and **Analytics**
- **Bookings** and **Calendar**
- **Clients**
- **Payments**
- **Delivery** of finished galleries
- **Messages** with replies
- **Portfolio** and **Services** content management

Booking and contact messages trigger email through EmailJS, and there's a WhatsApp shortcut for quick replies.

## Tech

| | |
| :-- | :-- |
| Frontend | HTML5, CSS3, vanilla JavaScript (one stylesheet and script per page) |
| Backend | Supabase (PostgreSQL + Auth + Storage), loaded from the jsDelivr CDN |
| Email | EmailJS |
| Tables used | `bookings`, `clients`, `payments`, `deliveries`, `services`, `portfolio_items`, `galleries`, `gallery_photos`, `availability`, `contact_messages`, `message_replies`, `admin_users` |

## Run it

No install needed. Serve the `frontend/` folder with any static server, for example the VS Code **Live Server** extension, or:

```bash
npx serve frontend
```

Then connect your own backend:

1. Create a Supabase project and the tables listed above.
2. Put your project URL and **anon** key in `frontend/javascript/supabase.js`.
3. Add your EmailJS service and template IDs where the `EMAILJS_*` constants are defined.

> **Security note:** the anon key is meant to be public, so everything depends on **Row Level Security**. Keep RLS on for every table, and only allow admin reads and writes for users listed in `admin_users`. Never put a `service_role` key in this folder.

## Project layout

```text
frontend/
├─ *.html            public pages
├─ admin/            admin pages
├─ css/              one stylesheet per page
└─ javascript/       one script per page + supabase.js + chatbot.js
```

<div align="center"><sub>Built by <a href="https://github.com/ZiphoKhanyile">Zipho Khanyile</a> · Durban, South Africa</sub></div>
