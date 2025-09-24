# Gaming Hub

A React + Firebase web application demonstrating a modern e‑commerce workflow with secure authentication, product browsing, cart/checkout, and responsive UI. Built with Create React App, Tailwind CSS, Redux Toolkit, and deployed to static hosts like Cloudflare Pages.

---

## Overview

Gaming Hub showcases a production-ready front end integrated with Firebase services. Users can register/login, view product details, manage a cart, and proceed through a checkout flow with shipping details. The app emphasizes clean UI/UX, performance, and mobile responsiveness.

## Features

- Authentication (Email/Password, Google, GitHub)
- Profile management (avatar, email, phone, address)
- Product catalog and detailed product views
- Cart and checkout flow with shipping details
- Responsive UI/UX with smooth animations
- Optional admin panel (separate repo) for product and user management

## Tech Stack

- React 18 + Create React App
- Tailwind CSS, Framer Motion, GSAP
- Redux Toolkit, React Router
- Firebase (Auth, Firestore, Storage)
- Static hosting on Cloudflare Pages (or Netlify/Vercel/Firebase Hosting)

## Scripts

```bash
npm start   # start dev server
npm run build   # production build
npm test    # if configured
```

## Quick Start

```bash
git clone https://github.com/Pavan181789/Gaming_Hub.git
cd Gaming_Hub
npm install
npm start
```

## Firebase Setup

- Add Firebase configuration to `src/firebase/config.js`.
- Firestore rules: `firestore.rules`
- Firestore indexes: `firestore.indexes.json`
- Storage rules: `storage.rules`

Enable Auth providers you need (Email/Password, Google, GitHub) in the Firebase Console, and configure OAuth credentials if required.

## Environment Variables (examples)

Create a `.env` file in the project root if needed:

```
REACT_APP_EMAIL_FROM=orders@yourdomain.com
REACT_APP_SUPPORT_EMAIL=support@yourdomain.com
```

If using Cloudflare Functions with Resend for emails, add `RESEND_API_KEY` in your Cloudflare Pages project settings.

## Deployment

Build and deploy the `build/` folder to Cloudflare Pages or another static host. The project is optimized for static hosting.

## Repository

https://github.com/Pavan181789/Gaming_Hub
