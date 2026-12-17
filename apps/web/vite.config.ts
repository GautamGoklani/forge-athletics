import {defineConfig} from 'vite'
import tailwind from '@tailwindcss/postcss'
export default defineConfig({css:{postcss:{plugins:[tailwind()]}},server:{host:'127.0.0.1',port:Number(process.env.WEB_PORT||5175),strictPort:true,proxy:{'/api':'http://127.0.0.1:'+(process.env.API_PORT||8789)}}})
