import { configureStore } from '@reduxjs/toolkit'
import { api } from './api'
import auth from '../features/auth/authSlice'

export const makeStore = () =>
  configureStore({
    reducer: { auth, [api.reducerPath]: api.reducer },
    middleware: (getDefault) => getDefault().concat(api.middleware),
  })

export const store = makeStore()
