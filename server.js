const express = require('express');
// 📌 1. เปลี่ยนวิธีเรียกใช้ Firebase เป็นแบบ Modular API
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore'); 

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    next();
});

// 📌 2. เชื่อมต่อฐานข้อมูลด้วยคำสั่งเวอร์ชันใหม่
let serviceAccount;
if (process.env.FIREBASE_CREDENTIALS) {
    // ถ้าอยู่บน Cloud ให้ดึงกุญแจจากที่ซ่อนไว้ (Environment Variables)
    serviceAccount = JSON.parse(process.env.FIREBASE_CREDENTIALS);
} else {
    // ถ้าทำในคอมตัวเอง ให้ดึงจากไฟล์ปกติ
    serviceAccount = require('./firebase-key.json'); 
}

initializeApp({
    credential: cert(serviceAccount)
});

const db = getFirestore(); 
const partiesRef = db.collection('parties'); 

// ==========================================
// 🚀 API Routes (เชื่อมต่อกับ Firestore)
// ==========================================

app.get('/api/parties', async (req, res) => {
    try {
        const snapshot = await partiesRef.orderBy('id', 'desc').get();
        const parties = [];
        
        snapshot.forEach(doc => {
            parties.push(doc.data());
        });
        
        res.json(parties);
    } catch (error) {
        console.error('Error getting parties:', error);
        res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงข้อมูล' });
    }
});

app.post('/api/parties', async (req, res) => {
    try {
        const { title, maxPeople, apptTime, creator } = req.body;
        const newId = Date.now(); 
        
        const newParty = {
            id: newId,
            title,
            maxPeople: parseInt(maxPeople),
            apptTime,
            creator,
            joinedUsers: [],
            createdAt: new Date().toISOString()
        };
        
        await partiesRef.doc(newId.toString()).set(newParty);
        res.json(newParty);
    } catch (error) {
        res.status(500).json({ message: 'เกิดข้อผิดพลาดในการสร้างตี้' });
    }
});

app.post('/api/parties/:id/join', async (req, res) => {
    try {
        const partyId = req.params.id; 
        const { username } = req.body;
        
        const docRef = partiesRef.doc(partyId);
        const doc = await docRef.get();
        
        if (!doc.exists) return res.status(404).json({ message: 'ไม่พบตี้นี้ในระบบ' });
        
        const party = doc.data();
        if (party.joinedUsers.length >= party.maxPeople) return res.status(400).json({ message: 'ตี้เต็มแล้วจ้า!' });
        if (party.joinedUsers.includes(username)) return res.status(400).json({ message: 'คุณอยู่ในตี้นี้แล้ว' });

        // 📌 3. อัปเดตวิธีเรียกใช้ arrayUnion แบบใหม่
        await docRef.update({
            joinedUsers: FieldValue.arrayUnion(username)
        });
        
        res.json({ message: 'จอยตี้สำเร็จ!' });
    } catch (error) {
        res.status(500).json({ message: 'เกิดข้อผิดพลาดในการจอยตี้' });
    }
});

app.post('/api/parties/:id/leave', async (req, res) => {
    try {
        const partyId = req.params.id;
        const { username } = req.body;
        
        const docRef = partiesRef.doc(partyId);
        
        // 📌 4. อัปเดตวิธีเรียกใช้ arrayRemove แบบใหม่
        await docRef.update({
            joinedUsers: FieldValue.arrayRemove(username)
        });
        
        res.json({ message: 'ยกเลิกจอยสำเร็จ' });
    } catch (error) {
        res.status(500).json({ message: 'เกิดข้อผิดพลาดในการยกเลิก' });
    }
});

app.delete('/api/parties/:id', async (req, res) => {
    try {
        const partyId = req.params.id;
        await partiesRef.doc(partyId).delete();
        res.json({ message: 'ลบตี้สำเร็จ' });
    } catch (error) {
        res.status(500).json({ message: 'เกิดข้อผิดพลาดในการลบตี้' });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server รันที่ http://localhost:${PORT}`);
    console.log(`🔥 เชื่อมต่อฐานข้อมูล Firebase สำเร็จเรียบร้อย!`);
});