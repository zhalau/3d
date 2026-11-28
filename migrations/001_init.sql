-- Barys Arena initial database schema and seed data

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user',
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verification_token VARCHAR(255),
    reset_token VARCHAR(255),
    reset_token_expires TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    description TEXT,
    opponent VARCHAR(255),
    event_date TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'upcoming',
    poster_url VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sectors (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    color VARCHAR(7) NOT NULL,
    price_multiplier DECIMAL(3,2) NOT NULL DEFAULT 1.00,
    view_image VARCHAR(500),
    total_rows INT NOT NULL,
    seats_per_row INT NOT NULL
);

CREATE TABLE IF NOT EXISTS seats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sector_id INT NOT NULL REFERENCES sectors(id) ON DELETE CASCADE,
    row_number INT NOT NULL,
    seat_number INT NOT NULL,
    base_price DECIMAL(10,2) NOT NULL,
    UNIQUE(sector_id, row_number, seat_number)
);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    seat_id UUID NOT NULL REFERENCES seats(id) ON DELETE CASCADE,
    total_price DECIMAL(10,2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    payment_method VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(event_id, seat_id)
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_event_id ON orders(event_id);
CREATE INDEX IF NOT EXISTS idx_orders_event_seat ON orders(event_id, seat_id);
CREATE INDEX IF NOT EXISTS idx_seats_sector_id ON seats(sector_id);

-- Seed data: 8 arena sectors
INSERT INTO sectors (name, color, price_multiplier, view_image, total_rows, seats_per_row)
VALUES
    ('VIP Center', '#D4AF37', 2.50, '/images/sectors/vip-center.jpg', 5, 12),
    ('Lower A',    '#0066CC', 1.50, '/images/sectors/lower-a.jpg',    8, 16),
    ('Lower B',    '#0077E6', 1.60, '/images/sectors/lower-b.jpg',    8, 16),
    ('Lower C',    '#0088FF', 1.50, '/images/sectors/lower-c.jpg',    8, 16),
    ('Upper A',    '#2E8B57', 1.00, '/images/sectors/upper-a.jpg',   10, 20),
    ('Upper B',    '#3CB371', 1.10, '/images/sectors/upper-b.jpg',   10, 20),
    ('Upper C',    '#48C9B0', 1.00, '/images/sectors/upper-c.jpg',   10, 20),
    ('Fan Zone',   '#E63946', 0.80, '/images/sectors/fan-zone.jpg',   6, 15)
ON CONFLICT (name) DO NOTHING;

-- Seed data: seats generated per sector row and seat count
INSERT INTO seats (sector_id, row_number, seat_number, base_price)
SELECT
    s.id,
    r.row_num,
    sn.seat_num,
    CASE s.name
        WHEN 'VIP Center' THEN 8000.00
        WHEN 'Lower A'    THEN 5000.00
        WHEN 'Lower B'    THEN 5000.00
        WHEN 'Lower C'    THEN 5000.00
        WHEN 'Upper A'    THEN 3000.00
        WHEN 'Upper B'    THEN 3000.00
        WHEN 'Upper C'    THEN 3000.00
        WHEN 'Fan Zone'   THEN 2500.00
        ELSE 3000.00
    END
FROM sectors s
CROSS JOIN LATERAL generate_series(1, s.total_rows) AS r(row_num)
CROSS JOIN LATERAL generate_series(1, s.seats_per_row) AS sn(seat_num)
ON CONFLICT (sector_id, row_number, seat_number) DO NOTHING;

-- Seed data: 3 upcoming KHL home matches at Barys Arena
INSERT INTO events (title, description, opponent, event_date, status, poster_url)
SELECT
    v.title,
    v.description,
    v.opponent,
    v.event_date,
    v.status,
    v.poster_url
FROM (
    VALUES
        (
            'Barys vs Avtomobilist',
            'KHL Regular Season home match at Barys Arena, Astana.',
            'Avtomobilist',
            NOW() + INTERVAL '7 days',
            'upcoming',
            '/images/events/barys-avtomobilist.jpg'
        ),
        (
            'Barys vs Ak Bars',
            'KHL Regular Season showdown against Ak Bars Kazan at Barys Arena.',
            'Ak Bars',
            NOW() + INTERVAL '14 days',
            'upcoming',
            '/images/events/barys-akbars.jpg'
        ),
        (
            'Barys vs Metallurg',
            'KHL Regular Season clash against Metallurg Magnitogorsk at Barys Arena.',
            'Metallurg',
            NOW() + INTERVAL '21 days',
            'upcoming',
            '/images/events/barys-metallurg.jpg'
        )
) AS v(title, description, opponent, event_date, status, poster_url)
WHERE NOT EXISTS (
    SELECT 1 FROM events e WHERE e.title = v.title
);
