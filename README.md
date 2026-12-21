PyProjectManagerV2 with frontend and backend

# How to run

Follow steps in `backend/README.md` to set up backend and `frontend/README.md` to set up frontend.

If done start backend by running the following in `backend` folder:
```
> uv run uvicorn app.main:app
```
Open separate terminal and run the following in `frontend` folder:
```
> pnpm dev
```
You can use `npm` instead also if required.

Open http://localhost:5173/ and the app is ready for you!!