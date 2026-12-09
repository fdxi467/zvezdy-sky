const STATS_API = 'https://calm-dream-ba71.deniskaliev38.workers.dev/';

// Запасные числа. Подписчики берутся из воркера, если он подключён.
// Розыгрыши и победителей Телеграм не отдаёт, их меняйте вручную.
const STATS = {
    subscribers: 1000,
    giveaways: 25,
    winners: 37
};

/* ===== Счётчики и автообновление ===== */
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function animateStat(el, target) {
    const from = Number(el.dataset.current || 0);
    el.dataset.current = target;
    if (reduceMotion || from === target) {
        el.textContent = target.toLocaleString('ru-RU');
        return;
    }
    const duration = 1600;
    const start = performance.now();
    function step(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(from + (target - from) * eased).toLocaleString('ru-RU');
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

async function loadSubscribers() {
    if (!STATS_API) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
        const res = await fetch(STATS_API, { signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        if (Number.isFinite(data.subscribers)) {
            STATS.subscribers = data.subscribers;
        }
    } catch (e) {
        // Если воркер недоступен, остаются прежние числа
    } finally {
        clearTimeout(timer);
    }
}

async function refreshStats() {
    await loadSubscribers();
    document.querySelectorAll('[data-stat]').forEach(el => {
        animateStat(el, STATS[el.dataset.stat] || 0);
    });
}

refreshStats();
setInterval(refreshStats, 5 * 60 * 1000); // обновление раз в 5 минут

/* ===== Отзывы (работают только на странице reviews.html) ===== */
const reviewForm = document.getElementById('review-form');

if (reviewForm) {
    const REVIEWS_API = STATS_API ? STATS_API.replace(/\/+$/, '') + '/reviews' : '';
    const reviewsList = document.getElementById('reviews-list');
    const reviewStatus = document.getElementById('review-status');
    const reviewSubmit = document.getElementById('review-submit');

    function setReviewStatus(text, type) {
        reviewStatus.textContent = text;
        reviewStatus.className = 'form-note' + (type ? ' ' + type : '');
    }

    function showReviewsMessage(text) {
        reviewsList.textContent = '';
        const p = document.createElement('p');
        p.className = 'reviews-empty';
        p.textContent = text;
        reviewsList.appendChild(p);
    }

    function renderReviews(reviews) {
        if (!reviews.length) {
            showReviewsMessage('Пока отзывов нет. Станьте первым!');
            return;
        }
        reviewsList.textContent = '';
        reviews.forEach(r => {
            const item = document.createElement('div');
            item.className = 'review';

            const text = document.createElement('p');
            text.className = 'review-text';
            text.textContent = r.text;

            const author = document.createElement('div');
            author.className = 'review-author';

            const name = document.createElement('span');
            name.textContent = r.name;

            const date = document.createElement('span');
            date.className = 'review-date';
            date.textContent = new Date(r.ts).toLocaleDateString('ru-RU');

            author.append(name, date);
            item.append(text, author);
            reviewsList.appendChild(item);
        });
    }

    async function loadReviews() {
        if (!REVIEWS_API) {
            showReviewsMessage('Отзывы пока недоступны.');
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
            const res = await fetch(REVIEWS_API, { signal: controller.signal });
            if (!res.ok) throw new Error('bad status');
            const data = await res.json();
            renderReviews(Array.isArray(data.reviews) ? data.reviews : []);
        } catch (e) {
            showReviewsMessage('Не удалось загрузить отзывы.');
        } finally {
            clearTimeout(timer);
        }
    }

    reviewForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!REVIEWS_API) {
            setReviewStatus('Отзывы пока недоступны.', 'error');
            return;
        }

        const name = document.getElementById('review-name').value.trim();
        const text = document.getElementById('review-text').value.trim();
        const website = document.getElementById('review-website').value;

        if (!name) {
            setReviewStatus('Укажите имя или юзернейм.', 'error');
            return;
        }
        if (text.length < 10) {
            setReviewStatus('Напишите отзыв подлиннее (минимум 10 символов).', 'error');
            return;
        }

        reviewSubmit.disabled = true;
        setReviewStatus('Отправляем…');
        try {
            const res = await fetch(REVIEWS_API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, text, website })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                reviewForm.reset();
                setReviewStatus('Спасибо! Отзыв отправлен и появится на сайте после проверки.', 'ok');
            } else {
                setReviewStatus(data.error || 'Не удалось отправить отзыв. Попробуйте позже.', 'error');
            }
        } catch (err) {
            setReviewStatus('Нет связи с сервером. Попробуйте позже.', 'error');
        } finally {
            reviewSubmit.disabled = false;
        }
    });

    loadReviews();
}

/* ===== Пепел ===== */
const canvas = document.getElementById('ash-canvas');
const ctx = canvas.getContext('2d');
let particles = [];

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class AshParticle {
    constructor() {
        this.reset(true);
    }

    // Выбираем позицию преимущественно по бокам экрана
    getSideX() {
        const isLeft = Math.random() < 0.5;
        if (canvas.width > 768) {
            const sideWidth = (canvas.width - 580) / 2;
            return isLeft
                ? Math.random() * sideWidth
                : canvas.width - Math.random() * sideWidth;
        } else {
            // На телефонах — ближе к левому и правому краям
            const edge = canvas.width * 0.22;
            return isLeft
                ? Math.random() * edge
                : canvas.width - Math.random() * edge;
        }
    }

    reset(initial = false) {
        this.x = this.getSideX();
        this.y = initial ? Math.random() * canvas.height : canvas.height + 20;
        this.size = Math.random() * 3.5 + 1.5;
        this.speedY = -(Math.random() * 0.7 + 0.35); // Плавный полет вверх
        this.swaySpeed = Math.random() * 0.02 + 0.008;
        this.swayAmplitude = Math.random() * 1.2 + 0.4;
        this.angle = Math.random() * Math.PI * 2;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotationSpeed = (Math.random() - 0.5) * 0.03;
        this.opacity = Math.random() * 0.55 + 0.2;
        this.stretch = Math.random() * 0.5 + 0.5; // Форма хлопья пепла
    }

    update() {
        this.y += this.speedY;
        this.angle += this.swaySpeed;
        this.x += Math.sin(this.angle) * this.swayAmplitude;
        this.rotation += this.rotationSpeed;

        if (this.y < -20) {
            this.reset();
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.beginPath();
        // Рисуем вытянутую частицу пепла
        ctx.ellipse(0, 0, this.size, this.size * this.stretch, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${this.opacity})`;
        ctx.shadowColor = 'rgba(255, 255, 255, 0.8)';
        ctx.shadowBlur = 8; // Мягкое свечение в стиле TG-стикеров
        ctx.fill();
        ctx.restore();
    }
}

function initParticles() {
    particles = [];
    const count = window.innerWidth > 768 ? 55 : 28;
    for (let i = 0; i < count; i++) {
        particles.push(new AshParticle());
    }
}

function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
        p.update();
        p.draw();
    });
    requestAnimationFrame(animate);
}

initParticles();
animate();