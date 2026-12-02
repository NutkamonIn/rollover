# จดเงิน • Rollover (iOS PWA + สแกนสลิปอัตโนมัติ)

เว็บแอปจดรายรับ–รายจ่ายรายเดือนสำหรับใช้งานส่วนตัวบน **iPhone (iOS PWA)** ที่ช่วย:
- **ยกยอดเงินเหลือข้ามเดือนอัตโนมัติ (Monthly Rollover):** เงินเหลือสิ้นเดือนยกไปบวกเดือนถัดไปทันที และแก้ย้อนหลังแล้วคำนวณลูกโซ่ใหม่ทั้งหมด
- **อ่านสลิปธนาคารไทยด้วย AI Vision:** ใช้ **Groq (ฟรี ไม่ต้องผูกบัตร/ไม่ต้องเติมเงิน)** เป็นค่าเริ่มต้น และสลับไปใช้ OpenRouter (`:free`), OpenAI-Compatible (Mistral / Ollama / Typhoon) หรือ Gemini ได้ แยกรายรับ / รายจ่าย / โอนระหว่างบัญชีตัวเอง ให้อัตโนมัติ พร้อมระบบกันสลิปซ้ำ
- **ส่งสลิปจาก iPhone ได้ทันทีด้วย Apple Shortcuts:** กด Share รูปสลิปจากแอปธนาคารหรือ LINE แล้วบันทึกเข้าแอปได้เลย
- **ฐานข้อมูล Turso (Cloud SQLite):** รันทดสอบในเครื่องเป็นไฟล์ SQLite (`./data/money.db`) ได้ทันที และขึ้น Vercel ฟรีโดยไม่โดน Pause

---

## 1. ทดสอบรันบนเครื่องตัวเอง (Local)

```bash
npm install
cp .env.example .env.local
```

เปิดไฟล์ `.env.local` แล้วใส่ API Key ฟรี (ไม่ต้องผูกบัตรเครดิต):
- **แนะนำ Groq (ฟรี ไม่ต้องผูกบัตร):** สมัครที่ https://console.groq.com/keys → สร้าง API Key แล้วนำมาใส่ใน `GROQ_API_KEY=...`
- **หรือ OpenRouter (ฟรีรุ่น `:free`):** สมัครที่ https://openrouter.ai/keys → ตั้ง `AI_PROVIDER=openrouter` และ `OPENROUTER_API_KEY=...`
- ส่วน `TURSO_DATABASE_URL` เว้นว่างไว้ก่อนได้ ระบบจะสร้างฐานข้อมูลใน `./data/money.db` ให้อัตโนมัติ

จากนั้นรัน:
```bash
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

---

## 2. ตั้งค่า Turso (ฐานข้อมูลบน Cloud ฟรี)

1. สมัครฟรีที่ https://turso.tech (ใช้ GitHub ล็อกอินได้)
2. สร้าง Database ใหม่ เช่นชื่อ `money-db` (เลือก Region ใกล้ไทย เช่น `sin` Singapore)
3. กดสร้าง Token และคัดลอกค่า 2 ตัวนี้เก็บไว้:
   - `TURSO_DATABASE_URL` (เช่น `libsql://money-db-xxx.turso.io`)
   - `TURSO_AUTH_TOKEN`

*(ไม่ต้องรัน SQL เองก็ได้ เพราะแอปจะสร้างตารางทั้งหมดจาก `db/schema.sql` ให้อัตโนมัติเมื่อเปิดใช้งานครั้งแรก)*

---

## 3. Deploy ขึ้น Vercel (ฟรี) เพื่อให้ iPhone ใช้งานได้ทุกที่

1. Push โค้ดขึ้น GitHub (ตรวจให้แน่ใจว่าไม่ได้อัปโหลด `.env.local` หรือ `data/` ขึ้นไปด้วย)
2. ไปที่ https://vercel.com → **Add New Project** → เลือก Repository นี้
3. ตั้งค่า **Environment Variables** บน Vercel ดังนี้:
   - `TURSO_DATABASE_URL` = URL จาก Turso
   - `TURSO_AUTH_TOKEN` = Token จาก Turso
   - `AI_PROVIDER` = `groq` (หรือ `openrouter` / `openai_compatible` / `gemini`)
   - `GROQ_API_KEY` = API Key ฟรีจาก Groq (หรือ `OPENROUTER_API_KEY` ถ้าใช้ OpenRouter)
   - `APP_PIN` = รหัส PIN 4–6 หลักที่คุณต้องการใช้ล็อกแอป (เช่น `1234`)
   - `APP_SECRET` = ข้อความสุ่มยาวๆ สำหรับเซ็น Session (เช่น สุ่ม 32 ตัวอักษร)
   - `SHORTCUT_TOKEN` = รหัสลับสำหรับให้ Apple Shortcuts ยิงรูปเข้ามา (เช่น สุ่ม 32 ตัวอักษร)
4. กด **Deploy** แล้วจะได้ลิงก์ `https://your-app.vercel.app`

---

## 4. ติดตั้งเป็นแอปบน iPhone (PWA)

1. เปิดลิงก์เว็บของคุณใน **Safari** บน iPhone
2. แตะปุ่ม **Share** (ไอคอนสี่เหลี่ยมมีลูกศรชี้ขึ้นด้านล่าง)
3. เลือก **"เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)**
4. เปิดแอปจากไอคอนบนหน้าจอโฮม → เข้าหน้า **ตั้งค่า** → เพิ่มข้อมูล **"บัญชีของฉัน"** (ชื่อไทย/อังกฤษ + เลขบัญชีท้าย 4 ตัว หรือเบอร์พร้อมเพย์) เพื่อให้ระบบแยกสลิป รายรับ / รายจ่าย / โอนตัวเอง ได้แม่นยำ

---

## 5. วิธีสร้าง Apple Shortcut เพื่อส่งสลิปเข้าแอปทันที

1. เปิดแอป **Shortcuts (คำสั่งลัด)** บน iPhone → กด **+** สร้างคำสั่งลัดใหม่ ตั้งชื่อว่า **`บันทึกสลิป`**
2. กดปุ่ม **(i)** ด้านล่าง → เปิด **Show in Share Sheet** → เลือกรับเฉพาะ **Images**
3. เพิ่ม Action: **Get Contents of URL**
   - **URL:** `https://<โดเมน-vercel-ของคุณ>/api/shortcut/slip`
   - **Method:** `POST`
   - **Headers:** กด Add new header
     - Key: `Authorization`
     - Text: `Bearer <SHORTCUT_TOKEN ที่คุณตั้งบน Vercel>`
   - **Request Body:** เลือก **Form** → กด Add new field → เลือก **File**
     - Key: `image`
     - File: เลือก **Shortcut Input**
4. เพิ่ม Action: **Get Dictionary Value**
   - Get: `Value` for Key `message` in `Contents of URL`
5. เพิ่ม Action: **Show Notification**
   - ใส่ค่า `Dictionary Value` ลงในข้อความแจ้งเตือน

**การใช้งานจริง:** เวลาโอนเงินเสร็จหรือได้รับสลิปทาง LINE → กดปุ่ม **Share** รูปสลิป → แตะ **`บันทึกสลิป`** → รอ 1–2 วินาที จะมีแจ้งเตือนเด้งบอกว่าบันทึกเป็นรายรับ/รายจ่ายเท่าไร และเหลือเงินเดือนนี้เท่าไรทันทีครับ
