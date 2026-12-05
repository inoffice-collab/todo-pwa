# รายการที่ต้องทำ (To-Do PWA)

## ไฟล์ในโปรเจกต์
- `index.html` — โครงสร้างหน้าเว็บ
- `style.css` — รูปแบบหน้าจอ Mobile-first
- `app.js` — ฟังก์ชันรายการและ IndexedDB
- `manifest.json` — ข้อมูลสำหรับติดตั้งเป็น PWA
- `sw.js` — Service Worker และ Cache สำหรับ Offline
- `icons/` — ไอคอนแอปสำหรับ Android

## เริ่มทดสอบในเครื่อง
ต้องเปิดผ่านเว็บเซิร์ฟเวอร์ ไม่ควรดับเบิลคลิก `index.html` เพราะ Service Worker ต้องใช้ HTTPS หรือ localhost

ตัวอย่างใช้ Python:
```bash
python -m http.server 8000
```
จากนั้นเปิด `http://localhost:8000`

## Deploy ด้วย GitHub Pages
1. สร้าง repository ใหม่บน GitHub และอัปโหลดไฟล์ทั้งหมด (รวมโฟลเดอร์ icons)
2. เข้า Settings → Pages
3. ใน Build and deployment เลือก Deploy from a branch
4. เลือก branch `main` และ folder `/ (root)` แล้วกด Save
5. รอ GitHub แสดง URL เช่น `https://ชื่อผู้ใช้.github.io/ชื่อ-repo/`

## Deploy ด้วย Netlify
1. เข้า https://app.netlify.com/ แล้วเข้าสู่ระบบ
2. เลือก Add new site → Deploy manually
3. ลากโฟลเดอร์โปรเจกต์ (หรือ ZIP ที่แตกไฟล์แล้ว) ไปวางในหน้า Deploy
4. ใช้ URL HTTPS ที่ Netlify สร้างให้

## ติดตั้งบน Android
1. เปิด URL เว็บไซต์ด้วย Chrome ขณะออนไลน์
2. รอให้หน้าเว็บโหลดครบ แล้วเปิดเมนู ⋮
3. เลือก Install app หรือ Add to Home screen (ข้อความอาจต่างกันตาม Chrome/Android)
4. เปิดจากไอคอนบนหน้าจอหลัก และทดสอบโดยเปิดโหมดเครื่องบิน

## หมายเหตุสำคัญ
- Offline ใช้งานได้หลังเปิดเว็บครั้งแรกและ Service Worker ติดตั้ง Cache สำเร็จแล้ว
- IndexedDB อยู่ในอุปกรณ์และโปรไฟล์เบราว์เซอร์นั้น ๆ การล้างข้อมูลเว็บไซต์/ถอนข้อมูลเบราว์เซอร์อาจทำให้ข้อมูลหาย ควร Export JSON เป็นระยะ
- Import จะรวมข้อมูลเข้ากับรายการเดิม โดยรายการที่มี ID ซ้ำจะถูกเขียนทับ ไม่ได้ลบรายการเดิมทั้งหมด
- เวอร์ชันนี้ใช้ Google Fonts เป็นตัวเลือกเสริม แต่ Service Worker ไม่พึ่งพา Google Fonts; หากไม่มีเน็ตจะใช้ฟอนต์สำรองในเครื่อง
- PWA ไม่สามารถรับประกันว่าเว็บไซต์จะทำงาน Offline ก่อนการเปิดครั้งแรกได้ และผู้ใช้ควรสำรอง JSON ก่อนย้ายเครื่อง
