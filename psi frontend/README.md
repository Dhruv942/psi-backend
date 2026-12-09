# PSI Frontend

Simple browser frontend for the backend in the parent project.

Start the API first:

```bash
cd "/Users/dhruvpatel/Desktop/psi marks"
npm start
```

Serve this folder from another terminal:

```bash
cd "/Users/dhruvpatel/Desktop/psi marks/psi frontend"
npx serve . -l 5173
```

Open `http://localhost:5173`. The frontend calls `http://localhost:3000` by default and uses the existing verify, register, rank, and leaderboard APIs.
