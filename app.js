const express = require('express');
const mysql = require('mysql2/promise');

const app = express();

app.use(express.json());

const db = mysql.createPool({
    host: process.env.DB_HOST || 'db',
    user: process.env.DB_USER || 'appuser',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'studentdb',
    waitForConnections: true,
    connectionLimit: 10
});

// Create the student table
async function initializeDatabase() {
    for (let attempt = 1; attempt <= 20; attempt++) {
        try {
            await db.execute(`
                CREATE TABLE IF NOT EXISTS students (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    name VARCHAR(100) NOT NULL,
                    email VARCHAR(150) NOT NULL
                )
            `);

            console.log('MySQL connected successfully');
            return;

        } catch (error) {
            console.log(`Database connection attempt ${attempt}: ${error.message}`);

            if (attempt === 20) {
                throw error;
            }

            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }
}

// Display application
app.get('/', (req, res) => {
    res.send(`
    <!DOCTYPE html>
    <html>
    <head>
        <title>Student Management</title>
        <style>
            body {
                font-family: Arial;
                background: #f1f5f9;
                padding: 40px;
            }

            .container {
                max-width: 650px;
                margin: auto;
                background: white;
                padding: 25px;
                border-radius: 10px;
            }

            input {
                width: 95%;
                padding: 12px;
                margin: 8px 0;
            }

            button {
                padding: 10px 18px;
                background: #2563eb;
                color: white;
                border: none;
                cursor: pointer;
            }

            li {
                padding: 10px;
                border-bottom: 1px solid #ddd;
            }

            .delete {
                background: #dc2626;
                margin-left: 10px;
            }
        </style>
    </head>

    <body>
        <div class="container">
            <h1>Student Management System</h1>

            <h3>Add New Student</h3>

            <form id="studentForm">
                <input id="name" placeholder="Student Name" required>
                <input id="email" type="email" placeholder="Email Address" required>
                <button type="submit">Save Student</button>
            </form>

            <h3>Student Records</h3>
            <ul id="students"></ul>
            <p id="message"></p>
        </div>

        <script>
            const form = document.getElementById('studentForm');
            const list = document.getElementById('students');
            const message = document.getElementById('message');

            async function loadStudents() {
                const response = await fetch('/api/students');
                const students = await response.json();

                list.replaceChildren();

                students.forEach(student => {
                    const item = document.createElement('li');

                    const details = document.createElement('span');
                    details.textContent =
                        student.id + ' - ' + student.name + ' (' + student.email + ')';

                    const button = document.createElement('button');
                    button.textContent = 'Delete';
                    button.className = 'delete';

                    button.onclick = async () => {
                        await fetch('/api/students/' + student.id, {
                            method: 'DELETE'
                        });
                        loadStudents();
                    };

                    item.append(details, button);
                    list.appendChild(item);
                });
            }

            form.addEventListener('submit', async (event) => {
                event.preventDefault();

                const response = await fetch('/api/students', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        name: document.getElementById('name').value,
                        email: document.getElementById('email').value
                    })
                });

                if (response.ok) {
                    message.textContent = 'Student saved successfully!';
                    form.reset();
                    loadStudents();
                } else {
                    message.textContent = 'Unable to save student.';
                }
            });

            loadStudents();
        </script>
    </body>
    </html>
    `);
});

// Get all students
app.get('/api/students', async (req, res) => {
    try {
        const [rows] = await db.execute(
            'SELECT * FROM students ORDER BY id DESC'
        );

        res.json(rows);
    } catch (error) {
        res.status(500).json({ error: 'Database error' });
    }
});

// Save a student
app.post('/api/students', async (req, res) => {
    try {
        const { name, email } = req.body;

        if (typeof name !== 'string' || typeof email !== 'string' ||
            !name.trim() || !email.trim()) {
            return res.status(400).json({ error: 'Name and email are required' });
        }

        const [result] = await db.execute(
            'INSERT INTO students (name, email) VALUES (?, ?)',
            [name.trim(), email.trim()]
        );

        res.status(201).json({
            message: 'Student added',
            id: result.insertId
        });

    } catch (error) {
        res.status(500).json({ error: 'Unable to save student' });
    }
});

// Delete a student
app.delete('/api/students/:id', async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id < 1) {
            return res.status(400).json({ error: 'Invalid student ID' });
        }

        const [result] = await db.execute(
            'DELETE FROM students WHERE id = ?',
            [id]
        );

        res.json({ deleted: result.affectedRows });
    } catch (error) {
        res.status(500).json({ error: 'Unable to delete student' });
    }
});

// Start application after database is ready
initializeDatabase()
    .then(() => {
        app.listen(3000, '0.0.0.0', () => {
            console.log('Application running on port 3000');
        });
    })
    .catch(error => {
        console.error('Application startup failed:', error);
        process.exit(1);
    });
