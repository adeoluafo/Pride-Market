# Pride Market

**A campus marketplace for businesses run by Lincoln University students.**

🌐 Live at **[pridemarket.deoluwa.com](https://pridemarket.deoluwa.com)** (sign-up requires a Lincoln University email)

<p align="center">
  <img src="docs/screenshots/splash.jpg" width="200" alt="Splash screen: the Pride Market wordmark, for Lincoln students">
  <img src="docs/screenshots/home.jpg" width="200" alt="Home page: search bar, category icons and the newest listings">
  <img src="docs/screenshots/sellers.jpg" width="200" alt="Student sellers: storefront cards with star ratings">
  <img src="docs/screenshots/dashboard.jpg" width="200" alt="Seller dashboard: editing a storefront with a 25-word bio limit">
</p>

---

## Purpose

Lincoln has plenty of student businesses: lash techs, barbers, bakers, clothing brands, tutors, event hosts. Most of them can only be found through Instagram reposts and word of mouth. Pride Market puts them all in one place:

- **Shoppers** browse student businesses by category, compare prices, read reviews, and contact sellers directly.
- **Sellers** get a free storefront and one link to share everywhere, plus a dashboard showing how many people viewed their listings and tapped to contact them.
- **The campus** gets a trusted space. Only verified students can join, and every seller is approved by an admin before going live.

Pride Market connects buyers and sellers. It doesn't process payments or host chats, so buyers pay and talk to sellers through the seller's own channels (Instagram, phone, booking page).

> Independent student project. Not run or endorsed by Lincoln University.

---

## How to use it

### As a shopper
1. **Sign up** with your Lincoln email and enter the 6-digit code that's emailed to you. It is most likely in your Junk folder
2. **Browse** from the home page or Explore. Search, or filter by category, price or availability.
3. **Open a listing** to see its photos (tap any photo to view it full screen), price and details.
4. **Tap Contact** to reach the seller through the method they chose.
5. **Leave a review** (1–5 stars) on a seller's storefront. Sellers can reply.

### As a seller
1. **Ask to sell**, either when you sign up or later from the Sell page. An admin reviews your request.
2. Once approved, open your **Dashboard** to set up your storefront: name, a short bio (25 words max), and how customers should contact you.
3. **Add listings**: products, services, digital goods or events, each with up to 5 photos.
4. **Share your storefront link** (`pridemarket.deoluwa.com/b/your-name`) on Instagram, in GroupMe or anywhere else.
5. Turn on **notifications** to hear about new reviews and customers wanting to reach you. On iPhone, first add Pride Market to your Home Screen.

### As an admin
Approve or decline seller requests, and hide or keep reviews that students report, from the **Admin** page.

### Run it on your own computer
Requires [Node.js](https://nodejs.org) 20 or newer.
```bash
npm install
cp .dev.vars.example .dev.vars   # local settings (emails print to the terminal instead of sending)
npm run db:reset:local           # create a local database with demo data
npm run dev                      # open the address it prints
npm test                         # run the unit tests
```
Full setup, deployment and the API reference are in **[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)**. For a guided tour of the code, see **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

---

## Technology

| Area | Tools |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS 4 |
| **Backend** | Cloudflare Workers (serverless API, 47 endpoints) |
| **Database** | Cloudflare D1 (SQLite), with versioned migrations |
| **File storage** | Cloudflare R2 (listing and profile photos, served privately through the API) |
| **Email** | Resend (verification and password-reset codes) |
| **Notifications** | In-app notification centre, plus phone push notifications using the Web Push standard (VAPID, service worker) |
| **Installable app** | Progressive Web App: add it to a phone's Home Screen like a native app |
| **Testing** | Vitest (121 unit tests), Puppeteer (12 browser test suites) |
| **Hosting** | Cloudflare, on a custom domain |

### Highlights
- **Security built in from scratch.** Passwords are hashed with PBKDF2, and only a hash of each sign-in token is stored. The server checks every request's permissions. Cross-site requests are blocked, failed sign-ins and resets are rate-limited, and uploaded files are checked by their actual contents, not just their names.
- **Privacy.** Photos are shrunk and stripped of location data before upload. Contact taps are counted without tracking who tapped. Push notifications carry no message text through Apple's or Google's servers.
- **Accessible.** Built to WCAG 2.2 AA: keyboard and screen-reader friendly, high contrast in light and dark mode, and respects Reduce Motion.
- **Mobile first.** Designed for phones, with a bottom tab bar and full-screen photo viewer, and installable to the Home Screen.

---

Built by **Adeoluwa**, a computer science senior at Lincoln University.
