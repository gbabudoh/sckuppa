-- Users and Subscription Tracking Table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    stripe_customer_id VARCHAR(255),
    stripe_subscription_id VARCHAR(255),
    subscription_status VARCHAR(50) DEFAULT 'free', -- 'free', 'active', 'canceled'
    tier_price DECIMAL(10, 2) DEFAULT 0.00,        -- tracks if they locked in $2.00 or $3.00
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Meetings and Rooms tracking Table
CREATE TABLE IF NOT EXISTS meetings (
    id SERIAL PRIMARY KEY,
    room_name VARCHAR(255) UNIQUE NOT NULL,
    host_id INT REFERENCES users(id) ON DELETE SET NULL,
    is_conference BOOLEAN DEFAULT FALSE,
    max_participants INT DEFAULT 2,
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP
);

-- Script-Notes storage Table (unique room_name for ON CONFLICT appends)
CREATE TABLE IF NOT EXISTS script_notes (
    id SERIAL PRIMARY KEY,
    room_name VARCHAR(255) UNIQUE NOT NULL REFERENCES meetings(room_name) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    transcript TEXT DEFAULT '',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
