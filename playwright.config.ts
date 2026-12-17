import {defineConfig} from '@playwright/test'
export default defineConfig({testMatch:'**/*.spec.ts',timeout:90000,use:{baseURL:'http://127.0.0.1:'+(process.env.WEB_PORT||5175),channel:'chrome',reducedMotion:'reduce',actionTimeout:15000}})
