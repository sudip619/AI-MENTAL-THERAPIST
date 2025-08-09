import os
import json
from flask import Flask, request, jsonify, g
from flask_cors import CORS
from dotenv import load_dotenv
from werkzeug.security import generate_password_hash, check_password_hash
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime
import requests # NEW: Import requests library
import time # Add this at the top of app.py


# Load environment variables from .env file
load_dotenv()

app = Flask(__name__)

# --- Database Configuration ---
# Format: mysql+pymysql://user:password@host/database_name
# IMPORTANT: Use the username and password you set in MySQL (e.g., 'mental':'mental')
# And the database name you created ('mental_health_chatbot_db')
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'mysql+pymysql://mental:mental@localhost/mental_health_chatbot_db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False # Suppress warning

db = SQLAlchemy(app)

# --- CORS Configuration ---
# IMPORTANT: In development, we allow requests from the frontend's origin (where index.html is served)
# If you are using VS Code's Live Server, it usually runs on http://127.0.0.1:5500
# For simplicity in development, CORS(app) allows all origins.
# In production, specify your exact frontend domain!
CORS(app)

# --- Secret Key ---
# Loaded from your .env file
app.config['SECRET_KEY'] = os.getenv('SECRET_KEY', 'your_fallback_secret_key_if_env_not_set')


# --- Database Models ---
# Your User model
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password_hash = db.Column(db.String(512), nullable=False) # Increased length to 512
    preferences = db.Column(db.Text, default='{}') # Stores user's Key Preferences/Goals as JSON string
    last_session_summary = db.Column(db.Text, default='{}') # Stores main points from last session as JSON string
    date_joined = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    def __repr__(self):
        return f'<User {self.username}>'

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

# Your MoodLog model - THIS IS THE MISSING PART FROM YOUR PREVIOUS CODE SNIPPET
class MoodLog(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    mood_name = db.Column(db.String(50), nullable=False) # e.g., 'happy', 'anxious'
    timestamp = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    # Relationship to User model (optional, but good for linking)
    user = db.relationship('User', backref=db.backref('mood_logs', lazy=True))

    def __repr__(self):
        return f'<MoodLog {self.mood_name} by User {self.user_id} at {self.timestamp}>'


# --- Helper function for Authorization ---
def get_current_user():
    auth_header = request.headers.get('Authorization')
    if not auth_header:
        return None

    try:
        token_type, token_value = auth_header.split(' ', 1)
        if token_type.lower() != 'bearer' or not token_value.startswith('dummy_token_user_id_'):
            return None
        
        user_id = int(token_value.replace('dummy_token_user_id_', ''))
        return User.query.get(user_id)
    except (ValueError, IndexError):
        return None

@app.before_request
def before_request_func():
    g.current_user = get_current_user()


# --- API Endpoints ---

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({'message': 'Username and password are required'}), 400

    existing_user = User.query.filter_by(username=username).first()
    if existing_user:
        return jsonify({'message': 'Username already exists'}), 409

    new_user = User(username=username)
    new_user.set_password(password)

    try:
        db.session.add(new_user)
        db.session.commit()
        print(f"Registered user: {username}")
        return jsonify({'message': 'User registered successfully!'}), 201
    except Exception as e:
        db.session.rollback()
        print(f"Database error during registration: {e}")
        return jsonify({'message': 'Registration failed due to server error.'}), 500


@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({'message': 'Username and password are required'}), 400

    user = User.query.filter_by(username=username).first()

    if not user or not user.check_password(password):
        return jsonify({'message': 'Invalid username or password'}), 401

    dummy_token = f"dummy_token_user_id_{user.id}"
    print(f"User logged in: {username}")

    return jsonify({
        'message': 'Login successful!',
        'token': dummy_token,
        'username': user.username,
        'user_id': user.id
    }), 200


@app.route('/api/profile', methods=['GET'])
def get_user_profile():
    if not g.current_user:
        return jsonify({'message': 'Authentication required.'}), 401

    try:
        preferences = json.loads(g.current_user.preferences)
    except json.JSONDecodeError:
        preferences = {}

    return jsonify({
        'username': g.current_user.username,
        'preferences': preferences,
        'date_joined': g.current_user.date_joined.isoformat()
    }), 200


@app.route('/api/profile', methods=['POST'])
def update_user_profile():
    if not g.current_user:
        return jsonify({'message': 'Authentication required.'}), 401

    data = request.get_json()
    new_preferences = data.get('preferences')

    if new_preferences is None or not isinstance(new_preferences, dict):
        return jsonify({'message': 'Invalid preferences data. Expected a dictionary.'}), 400

    try:
        current_preferences = json.loads(g.current_user.preferences)
    except json.JSONDecodeError:
        current_preferences = {}

    current_preferences.update(new_preferences)
    
    g.current_user.preferences = json.dumps(current_preferences)
    
    try:
        db.session.commit()
        print(f"User {g.current_user.username} updated preferences.")
        return jsonify({'message': 'Profile preferences updated successfully!', 'preferences': current_preferences}), 200
    except Exception as e:
        db.session.rollback()
        print(f"Database error during profile update: {e}")
        return jsonify({'message': 'Failed to update profile due to server error.'}), 500


@app.route('/api/mood', methods=['POST'])
def log_mood():
    if not g.current_user:
        return jsonify({'message': 'Authentication required.'}), 401

    data = request.get_json()
    mood = data.get('mood')

    if not mood:
        return jsonify({'message': 'Mood data is required.'}), 400

    allowed_moods = ["happy", "calm", "energized", "neutral", "anxious", "sad", "frustrated", "overwhelmed", "angry", "tired"]
    if mood not in allowed_moods:
        return jsonify({'message': 'Invalid mood value provided.'}), 400

    new_mood_log = MoodLog( # This line will now find the MoodLog class
        user_id=g.current_user.id,
        mood_name=mood
    )

    try:
        db.session.add(new_mood_log)
        db.session.commit()
        print(f"User {g.current_user.username} logged mood: {mood}")
        return jsonify({'message': 'Mood logged successfully!', 'mood': mood}), 201
    except Exception as e:
        db.session.rollback()
        print(f"Database error during mood logging: {e}")
        return jsonify({'message': 'Failed to log mood due to server error.'}), 500


@app.route('/api/chat', methods=['POST'])
def chat():
    if not g.current_user:
        return jsonify({'message': 'Authentication required.'}), 401

    data = request.get_json()
    user_message_content = data.get('message')

    if not user_message_content:
        return jsonify({'message': 'Message content is required.'}), 400

    DEEPSEEK_API_KEY = os.getenv('DEEPSEEK_API_KEY')
    if not DEEPSEEK_API_KEY:
        return jsonify({'message': 'DeepSeek API key not configured on server.'}), 500

    DEEPSEEK_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions"

    messages = [
        {"role": "user", "content": user_message_content}
    ]

    try:
        headers = {
            "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
            "Content-Type": "application/json",
            'HTTP-Referer': 'http://127.0.0.1:3000',
            'X-Title': 'DeepSeek AI Therapist'
        }

        payload = {
            "model": "deepseek/deepseek-r1:free",
            "messages": messages
        }

        start_time = time.time()
        response = requests.post(DEEPSEEK_ENDPOINT, headers=headers, json=payload)
        response.raise_for_status()
        end_time = time.time()
        print(f"Time taken to get DeepSeek response: {end_time - start_time:.2f} seconds")


        deepseek_data = response.json()
        bot_reply = deepseek_data.get('choices')[0].get('message').get('content')

        print(f"User {g.current_user.username} chatted. Bot reply snippet: {bot_reply[:50]}...")
        return jsonify({'message': 'AI response received!', 'reply': bot_reply}), 200

    except requests.exceptions.RequestException as e:
        print(f"Error calling DeepSeek API: {e}")
        return jsonify({'message': 'Failed to get response from AI. Network or API error.'}), 500
    except Exception as e:
        print(f"Unexpected error processing AI response: {e}")
        return jsonify({'message': 'Failed to process AI response.'}), 500


@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({'status': 'ok', 'message': 'Backend is running!'}), 200

# --- Mood History Endpoint ---
@app.route('/api/mood/history', methods=['GET'])
def get_mood_history():
    if not g.current_user:
        return jsonify({'message': 'Authentication required.'}), 401

    # Query all mood logs for the current user, ordered by timestamp
    mood_logs = MoodLog.query.filter_by(user_id=g.current_user.id).order_by(MoodLog.timestamp.asc()).all()

    # Prepare data for frontend
    history_data = []
    for log in mood_logs:
        history_data.append({
            'mood_name': log.mood_name,
            'timestamp': log.timestamp.isoformat() # Convert datetime object to ISO format string
        })

    print(f"User {g.current_user.username} retrieved {len(history_data)} mood logs.")
    return jsonify(history_data), 200

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
        print("Database tables checked/created.")
    print("--- Flask Backend Starting ---")
    print(f"Secret Key loaded: {app.config['SECRET_KEY']}")
    app.run(debug=True, port=5000)

