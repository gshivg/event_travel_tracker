# Travel Desk: IEEE ANTS, IIT Roorkee

A private web app for the travel & accommodation team: attendees (dignitaries, speakers, students…), where they stay, their flights,
road transfers (vehicle number + driver contact), tasks, and who is doing what.

**Stack (all free tiers):** Next.js 16 on **Vercel** · **Supabase** (Postgres database, email-code sign-in, private file storage) ·
OpenStreetMap (travel times, place search) · AirLabs (optional live flight status) · Gmail (optional e-mails).

## Features

| Area | What it does |
|---|---|
| **Attendees** | Dignitaries, speakers, students… with a type, diet, accessibility, protocol notes, liaison volunteer. Two tick-boxes per person, **"We arrange travel"** and **"We arrange stay"**, so self-arranged attendees don't raise warnings. Phone numbers are visible only to coordinators, the person's liaison and escorts. |
| **Accommodation** | Hotel / guest house, room, check-in/out, status (planned → booked → checked in → out). |
| **Flights** | Flight number, times, terminal, PNR, ticket upload (private). Live status from AirLabs, or update the expected time by hand. |
| **Road transfers** | Pickup / drop / local trip, vehicle + driver, escort. Each trip shows its **pickup** and **drop** times; tick "Relevant" to also show when the driver must leave. **Dispatch time is calculated automatically** from the flight time + OpenStreetMap driving time + traffic buffer, and is re-calculated when a flight is delayed. |
| **Places** | Airports (DED, DEL), stations (Haridwar, Roorkee), campus: add more any time, find them on the map, see travel times to every hub. |
| **E-buggies** | Campus buggies with driver call/WhatsApp, a buggy in-charge, routes through halls and hostels drawn on a campus map, and **live location** from the driver's phone (a private link, no app needed). |
| **In-charges (group trips)** | On the Vehicles page: bus runs for groups (e.g. students to the banquet): date, from → to, buses × seats, the actual buses once known, and several in-charges (team members get notified; outsiders by name + phone). Shows on the timeline and duty sheets; warns if a bus is double-booked. |
| **Reminders** | Anyone can add one and tag teammates. Tagged people are notified at once; when it's due it shows as an alert at the top of the sidebar (banner on phones) for everyone involved until someone ticks it off. Optional pop-up on the device while the site is open. Only the creator and tagged people see it. |
| **Tasks** | Assign, due date, priority, status, comments; assignee gets a notification (+ email). |
| **Roles** | Admin (profs: manage the invite list), Coordinator (edit everything), Volunteer (view; update own tasks and trips). |
| **Dashboard** | Next-12-hour dispatch board, today's flights, my tasks, unassigned, overdue, critical warnings. Auto-refreshes. |
| **Timeline** | Hour-by-hour view of every landing, dispatch, pickup and check-in for a day. Printable. |
| **Warnings** | Car or escort double-booked, room double-booked, flight with no car, no room for someone whose stay the team arranges, dispatch overdue, missing driver phone, etc. |
| **One-tap contact** | Call / WhatsApp buttons everywhere; WhatsApp to a driver comes pre-filled with the full trip brief and a Google Maps route. |
| **Import / export** | Import attendees (with who arranges travel/stay), flights, hotels and vehicles from one Excel/CSV sheet (template included). Export everything to Excel. Printable master sheet (PDF). Every section (Attendees, Accommodation, Flights, Road, Vehicles, E-buggies, Tasks, Places, Team) has a **PDF** button that downloads that section, grouped by day / place / vehicle, with gaps in red. |
| **Duty sheets** | Printable schedule for each driver and each volunteer. |
| **Calendar** | Everyone can add their own duties (tasks, escort trips, in-charge duties, reminders) to Google / Apple / Outlook calendar in one click from Duty sheets or Profile. Private link per person; it keeps updating. |
| **Notifications** | In-app bell; optional email via Gmail. |
| **Activity log** | Who changed what, when. |
| **Dark / light mode** | Follows the phone/computer setting; toggle in the header. Mobile-first layout with bottom navigation. |

---

## Hosting it: step by step (about 30–40 minutes, all free)

You need: a GitHub account (this repo) and a Gmail account for the team (to send sign-in codes). Do the steps in order.

### Step 1: Create the Supabase project (database + login)

1. Go to <https://supabase.com> → **Start your project** → sign in with GitHub.
2. **New project**:
   - Name: `travel-desk`
   - Database password: click *Generate*, and save it somewhere safe (you won't need it day-to-day).
   - Region: **South Asia (Mumbai)**, so data stays in India and is fast.
   - Plan: **Free**.
   - **Data access** (under security/advanced options):
     - ✅ **Enable Data API**: required, the app talks to the database through it.
     - ⬜ **Grant API access to new tables automatically**: leave **off**. `schema.sql` grants exactly what the app needs.
     - ✅ **Enable RLS on new tables automatically**: turn **on** as a safety net (the schema enables it anyway).
   - Click **Create new project** and wait ~2 minutes.
3. Left sidebar → **SQL Editor** → **New query**. Open [`supabase/schema.sql`](supabase/schema.sql) from this repo,
   copy **all** of it, paste, click **Run**. You should see *Success. No rows returned*.
4. Still in the SQL Editor, run this with **your own** email(s), the addresses the admins will sign in with:
   ```sql
   insert into allowed_emails (email, role, full_name) values
     ('your.email@gmail.com', 'admin', 'Your Name'),
     ('prof.name@iitr.ac.in', 'admin', 'Prof. Name');
   ```
   (Emails must be lower-case. Everyone else can be invited later from the app's **Team** page.)
5. Left sidebar → **Project Settings** → **API Keys** (or **Data API**). Note down:
   - **Project URL** (looks like `https://abcdxyz.supabase.co`)
   - **Publishable key** (`sb_publishable_…`). If you only see "anon public", use that.

   ⚠️ Never copy the **secret / service_role** key anywhere. This app does not need it.

### Step 2: Sign-in by email code (send codes from a Gmail account)

People sign in by typing their email and then the 6-digit code they receive. Supabase's built-in mailer only sends a
handful of emails per hour, so connect a Gmail account:

1. Create (or use) a team Gmail account, e.g. `ieeeants.travel@gmail.com`.
   Turn on **2-Step Verification** at <https://myaccount.google.com/security>, then create an **App password** at
   <https://myaccount.google.com/apppasswords> (name it "Supabase"). Copy the 16 letters and remove the spaces.
2. Supabase → **Authentication** → **Emails** → **SMTP Settings** → **Enable custom SMTP**:

   | Field | Value |
   |---|---|
   | Sender email | the Gmail address |
   | Sender name | `Travel Desk · IEEE ANTS` |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | the Gmail address |
   | Password | the 16-letter app password |

   Save.
3. Supabase → **Authentication** → **Emails** → **Templates**. Open [`supabase/email-code-template.html`](supabase/email-code-template.html),
   and paste it into **both** the **Magic Link** template and the **Confirm signup** template (replace what is there). Subject for both:
   `Your Travel Desk sign-in code`. Save each.
4. Supabase → **Authentication** → **Sign In / Providers** → **Email**: make sure it is **enabled** and **Email OTP Length** is **6**. Save.
5. (Recommended) **Authentication** → **Rate Limits**: set *emails per hour* to about **100**.

On iPhone/iPad/Mac (iOS 17 / macOS Sonoma or newer) the code from the Mail app usually appears above the keyboard,
so one tap fills it in. Elsewhere, copy and paste it. The app signs you in as soon as 6 digits are entered.

### Step 3: Deploy on Vercel

1. Go to <https://vercel.com> → **Sign up** with GitHub (choose the free *Hobby* plan).
2. **Add New… → Project** → find `event_travel_tracker` → **Import**. (If it isn't listed, click *Adjust GitHub App Permissions* and give Vercel access to the repo.)
3. Framework is detected as **Next.js**. Vercel sees `bun.lock` and uses bun automatically. Don't change build settings.
4. Open **Environment Variables** and add (copy names exactly):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL from Step 1.5 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable (or anon) key from Step 1.5 |
   | `CRON_SECRET` | any long random text, e.g. from <https://www.random.org/strings/> |

   Optional (add now or later, then **Redeploy**): see Step 5.
5. Click **Deploy**. After ~1–2 minutes you get a URL like `https://event-travel-tracker.vercel.app`. Copy it.

### Step 4: Tell Supabase your site's address

Supabase → **Authentication** → **URL Configuration**:
- **Site URL**: your Vercel URL, e.g. `https://event-travel-tracker.vercel.app`
- **Redirect URLs** → *Add URL* (both):
  ```
  https://event-travel-tracker.vercel.app/auth/callback
  http://localhost:3000/auth/callback
  ```
Save. Now open your Vercel URL → enter an email from Step 1.4 → type the code from your inbox. You're in as admin. 🎉

### Step 5 (optional): Live flight status and email notifications

**Live flight status (AirLabs, free: 1,000 lookups/month):**
1. Sign up at <https://airlabs.co> → dashboard → copy your **API key**.
2. Vercel → your project → **Settings → Environment Variables** → add `AIRLABS_API_KEY` → then **Deployments → ⋯ → Redeploy**.
3. On the day, press *Refresh live status* on a flight (or *Refresh next 12 h* on the Flights page). AirLabs only knows today's flights, so
   for future dates the app keeps the scheduled time. You can always type the expected time by hand on any flight.

**Email notifications (Gmail, free):**
1. Reuse the Gmail account and app password from Step 2.
2. Add to Vercel env vars: `SMTP_USER` = the Gmail address, `SMTP_PASS` = the 16-letter app password (no spaces). Redeploy.

People then get an email when a task is assigned to them or they are made escort for a trip (in-app notifications work without this).

### Step 6: Set up the event in the app

1. **Team** → invite volunteers (paste many emails at once) and coordinators. They sign in with a code sent to that exact email.
   Ask everyone to open **their name (top right) → Profile** and add their phone number (for call/WhatsApp buttons).
2. **Places** → check the six starter places (airports, stations, IIT Roorkee). The coordinates are approximate, so fix them if needed,
   and **add each hotel / guest house** using the map search (the coordinates are what make travel times work).
3. **Settings** → adjust the buffers (traffic %, airport reporting time…). For trips to Delhi IGI, 40–60% traffic buffer is sensible.
4. **Import / export** → download the template, fill in attendees (+ who arranges their travel/stay, flights, hotels) and vehicles, and import. Or add them one by one.
5. For every flight, add a **pickup/drop** (the Warnings page lists flights without a car). Assign vehicle + escort.

### Updating an existing installation

When a new version needs a database change, it comes as a file in [`supabase/migrations/`](supabase/migrations/).
Run each new file **once** in Supabase → SQL Editor (they are safe to run twice).

| File | What it adds |
|---|---|
| `002_attendee_arrangements.sql` | "We arrange travel / stay" tick-boxes. Existing attendees are ticked if they already have flights/cars (travel) or a room (stay). |
| `003_buggies.sql` | E-buggies tab: campus buggies, their routes on a map, live location from the drivers' phones. Adds place types *Hostel / Bhawan* and *Hall / venue*. |
| `004_group_trips_reminders.sql` | **In-charges** on the Vehicles page (group bus trips, e.g. banquet / Ganga Aarti, with who is responsible) and **Reminders** with tagging and sidebar alerts. |
| `005_times_tasks_calendar.sql` | Per-trip **Relevant** tick-boxes for pickup / drop / driver-leaves times (driver-leaves hidden by default). Group-trip and e-buggy in-charges get **tasks automatically**. Personal **calendar links**. Run after 003 and 004. |
| `006_events.sql` | **Events** section (Ganga Aarti visit, banquet, …): venue, meeting point, linked buses and a note for guests. Events can be ticked into a guest's **itinerary PDF**. Run after 004. |
| `007_cab_vendors.sql` | **Cab vendors** on the Road transfers page: agency, contact person, phones. Each trip and each car can be linked to a vendor; the vendor shows next to the driver. Turns any old free-text vendor on cars into vendor records. |
| `008_itinerary_contacts.sql` | **Itinerary contacts** (Settings): people printed on every guest itinerary, e.g. the student volunteer and the faculty coordinator. |
| `009_faculty_contact.sql` | **Faculty contact** for each attendee (name and phone), besides the student liaison. Printed on their itinerary. |
| `010_optional_car_number.sql` | **Vehicle number optional**: add a vendor's car (type, driver) before its number is known. |
| `011_flight_seat.sql` | **Seat number** on each flight, printed on the guest's itinerary and the flights PDF. |
| `012_add_member_without_signup.sql` | **Add team members without sign-up** (Team page): name and phone, email optional. They appear in every picker and get a duty sheet. |
| `013_bus_vendor.sql` | **Bus vendor** on group trips: the vendor's duty sheet lists the bus trips and the buses assigned (or NO BUS ASSIGNED). |

A fresh install only needs `schema.sql`, which already includes every migration.

### Keeping it awake, and after the event

- Free Supabase projects pause after ~7 days with no use. A daily Vercel Cron job (`vercel.json`) pings the database so this doesn't happen.
  If it ever pauses anyway, open the Supabase dashboard and click **Restore**.
- **After the event:** Import/export → *Download Excel* for your records, then delete the Supabase project
  (Project Settings → General → Delete project). That removes all guests' personal data.

---

## E-buggies (campus shuttles)

1. Add every hall, hostel and gate the buggies serve on the **Places** page (type *Hostel / Bhawan* or *Hall / venue*).
   Paste the location from Google Maps if OpenStreetMap doesn't know the spot.
2. **E-buggies → + Route**: pick the stops in order. The line on the map follows campus paths where OpenStreetMap has them.
3. **E-buggies → + Buggy**: name, driver, phone, and route.

**Live tracking (free, no app):** each buggy gets a private link (**Copy tracking link** / **Send link to driver** on WhatsApp).
The driver opens it on their phone, allows location, and taps **Start**. The page keeps the screen on and sends the position
every ~10 seconds while moving. The E-buggies map refreshes every 15 s; a buggy not heard from for 3 minutes is shown faded.

- A web page can't send location while the screen is off or another app is open. Ask drivers to keep the page open and the phone on charge.
- **More reliable option:** the free **Traccar Client** app (Android/iPhone) keeps sending in the background.
  In the app set *Server URL* to `https://<your-site>/api/track` and *Device identifier* to the code at the end of the buggy's tracking link
  (the part after `/track/`), then switch the service on.
- The link only lets someone report that buggy's location and status. It cannot read anything. If a link leaks, open the buggy and
  press **Make a new link**; the old one stops working immediately.
- Only the latest position is stored. There is no location history.

## Keys and secrets

- Real keys live only in **`.env.local`** (on your laptop) and in **Vercel → Settings → Environment Variables**.
  `.env*` files are git-ignored; only `.env.example` (no values) is committed.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is designed to be public (it ships to the browser). The data is protected by
  row-level security rules inside the database (`supabase/schema.sql`), not by hiding that key.
- `AIRLABS_API_KEY`, `SMTP_PASS`, `CRON_SECRET` are server-only and never sent to the browser.
- The Supabase **secret / service_role** key is not used anywhere. Don't add it.

## Privacy and access

- Only emails on the invite list can sign in. Removing someone on the Team page cuts their access immediately.
- Volunteers see guest names, rooms and trips, but **not** guest phone numbers/emails unless they are that guest's liaison or escort.
- Tickets are stored in a private bucket and opened through 2-minute signed links.
- Search engines are told not to index the site; it cannot be embedded in other sites.
- Every change is recorded in the Activity log (coordinators/admins).

## Local development

```bash
cp .env.example .env.local     # fill in the two Supabase values
bun install
bun dev                        # http://localhost:3000
bun run test                   # unit tests (schedule maths, IST handling, Excel dates, clash detection)
bun run lint && bun run typecheck
```

How dispatch times are calculated (`src/lib/schedule.ts`):

- **Pickup (arrival):** driver must be at the airport when the flight lands → *leave by* = landing − (map time × (1 + traffic %) + fixed buffer).
  Guest in car = landing + exit time.
- **Drop (departure):** guest at airport *reporting time* before take-off → guest in car = that − buffered travel → driver at hotel *lead time* earlier.
- **Local trip:** from the pickup time you enter.
