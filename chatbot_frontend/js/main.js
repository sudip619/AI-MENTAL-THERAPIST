// --- DOM Element References ---
// Navigation links
const navChat = document.getElementById('nav-chat');
const navProfile = document.getElementById('nav-profile');
const navMoodTrends = document.getElementById('nav-mood-trends');
const navLogout = document.getElementById('nav-logout');
const navLoginRegister = document.getElementById('nav-login-register');

// View sections
const authView = document.getElementById('auth-view');
const chatView = document.getElementById('chat-view');
const profileView = document.getElementById('profile-view');
const moodTrendsView = document.getElementById('mood-trends-view');

// Auth specific elements
const loginSection = document.getElementById('login-section');
const registerSection = document.getElementById('register-section');
const showRegisterLink = document.getElementById('show-register');
const showLoginLink = document.getElementById('show-login');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const loginUsernameInput = document.getElementById('login-username');
const loginPasswordInput = document.getElementById('login-password');
const registerUsernameInput = document.getElementById('register-username');
const registerPasswordInput = document.getElementById('register-password');
const registerConfirmPasswordInput = document.getElementById('register-confirm-password');

// Profile specific elements
const preferencesForm = document.getElementById('preferences-form');
const mainConcernSelect = document.getElementById('main-concern');
const copingStrategiesCheckboxes = document.querySelectorAll('#coping-strategies input[type="checkbox"]');
const profileUsernameDisplay = document.getElementById('profile-username-display');

// Mood selector elements
const moodSelector = document.getElementById('mood-selector');

// Chart elements
const moodChartCanvas = document.getElementById('moodChart'); // Reference to the small chart canvas

// Modal elements (NEW)
const chartModal = document.getElementById('chart-modal');
const closeChartModalButton = document.getElementById('close-chart-modal');
const expandedMoodChartCanvas = document.getElementById('expandedMoodChart'); // Reference to the expanded chart canvas


// --- Global State Variables ---
let isLoggedIn = false; // Tracks user login status
let currentUsername = null; // Stores the logged-in username
let currentUserId = null; // Stores the logged-in user's ID
let myMoodChart = null; // To store our Chart.js instance for the smaller chart
let myExpandedMoodChart = null; // To store our Chart.js instance for the larger chart (NEW)
let loadedChartData = null; // To store the raw mood data after loading, for reuse by expanded chart (NEW)


// Define your backend API base URL
const API_BASE_URL = 'http://127.0.0.1:5000/api'; // IMPORTANT: Ensure this matches your Flask backend's port

// --- Helper Functions ---

/**
 * Hides all main view sections.
 */
function hideAllViews() {
    authView.style.display = 'none';
    chatView.style.display = 'none';
    profileView.style.display = 'none';
    moodTrendsView.style.display = 'none';
    document.querySelectorAll('section').forEach(section => {
        section.classList.remove('active-view');
    });
}

/**
 * Shows a specific view section.
 * @param {HTMLElement} viewElement - The DOM element of the view to show.
 */
function showView(viewElement) {
    hideAllViews();
    viewElement.style.display = 'flex';
    viewElement.classList.add('active-view');
}

/**
 * Updates navigation links based on login status.
 */
function updateNavVisibility() {
    if (isLoggedIn) {
        navLoginRegister.style.display = 'none';
        navLogout.style.display = 'inline';
        navChat.style.display = 'inline';
        navProfile.style.display = 'inline';
        navMoodTrends.style.display = 'inline';
    } else {
        navLoginRegister.style.display = 'inline';
        navLogout.style.display = 'none';
        navChat.style.display = 'none';
        navProfile.style.display = 'none';
        navMoodTrends.style.display = 'none';
        showView(authView);
    }
}

/**
 * Displays an alert message (can be replaced with a more sophisticated UI notification later).
 * @param {string} message - The message to display.
 * @param {boolean} isSuccess - True for success, false for error.
 */
function showAlert(message, isSuccess = true) {
    alert(message);
}

/**
 * Helper to make authenticated API requests.
 * Automatically adds Authorization header and handles common errors.
 */
async function makeAuthenticatedRequest(url, method = 'GET', data = null) {
    const token = localStorage.getItem('authToken');
    if (!token) {
        showAlert('You are not logged in.', false);
        handleLogout();
        throw new Error('No authentication token found.');
    }

    const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };

    const config = {
        method: method,
        headers: headers
    };

    if (data) {
        config.body = JSON.stringify(data);
    }

    const response = await fetch(url, config);

    if (response.status === 401 || response.status === 403) {
        const errorData = await response.json();
        showAlert(errorData.message || 'Session expired or unauthorized. Please log in again.', false);
        handleLogout();
        throw new Error('Unauthorized or session expired.');
    }
    return response;
}

// --- Authentication Logic ---

async function handleRegister(event) {
    event.preventDefault();

    const username = registerUsernameInput.value.trim();
    const password = registerPasswordInput.value;
    const confirmPassword = registerConfirmPasswordInput.value;

    if (!username || !password || !confirmPassword) {
        showAlert('Please fill in all fields.', false);
        return;
    }

    if (password !== confirmPassword) {
        showAlert('Passwords do not match.', false);
        return;
    }

    console.log('Attempting to register:', username);
    try {
        const response = await fetch(`${API_BASE_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();
        if (response.ok) {
            showAlert(data.message || 'Registration successful!', true);
            loginSection.style.display = 'block';
            registerSection.style.display = 'none';
            loginUsernameInput.value = username;
            registerForm.reset();
        } else {
            showAlert(data.message || 'Registration failed. Please try again.', false);
        }
    } catch (error) {
        console.error('Registration API call failed:', error);
        showAlert('Network error or server unavailable during registration.', false);
    }
}

async function handleLogin(event) {
    event.preventDefault();

    const username = loginUsernameInput.value.trim();
    const password = loginPasswordInput.value;

    if (!username || !password) {
        showAlert('Please enter both username and password.', false);
        return;
    }

    console.log('Attempting to login:', username);
    try {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await response.json();
        if (response.ok) {
            isLoggedIn = true;
            currentUsername = username;
            currentUserId = data.user_id;
            localStorage.setItem('authToken', data.token);
            localStorage.setItem('username', username);
            localStorage.setItem('userId', data.user_id);

            showAlert(data.message || `Welcome, ${username}!`, true);
            loginForm.reset();
            updateNavVisibility();
            showView(chatView);
        } else {
            showAlert(data.message || 'Login failed. Invalid credentials.', false);
            loginPasswordInput.value = '';
        }
    } catch (error) {
        console.error('Login API call failed:', error);
        showAlert('Network error or server unavailable during login.', false);
    }
}

function handleLogout() {
    isLoggedIn = false;
    currentUsername = null;
    currentUserId = null;
    localStorage.removeItem('authToken');
    localStorage.removeItem('username');
    localStorage.removeItem('userId');
    showAlert('You have been logged out.', true);
    updateNavVisibility();
    showView(authView);
}

// --- User Profile Logic ---

async function loadUserProfile() {
    const username = localStorage.getItem('username');
    if (username) {
        profileUsernameDisplay.textContent = username;
    }

    try {
        const response = await makeAuthenticatedRequest(`${API_BASE_URL}/profile`, 'GET');
        const data = await response.json();

        if (response.ok) {
            const preferences = data.preferences;
            if (preferences.main_concern) {
                mainConcernSelect.value = preferences.main_concern;
            } else {
                mainConcernSelect.value = "";
            }

            copingStrategiesCheckboxes.forEach(checkbox => {
                checkbox.checked = false;
            });
            if (preferences.coping_strategies && Array.isArray(preferences.coping_strategies)) {
                copingStrategiesCheckboxes.forEach(checkbox => {
                    checkbox.checked = preferences.coping_strategies.includes(checkbox.value);
                });
            }
            showAlert('Profile loaded successfully.', true);
        } else {
            showAlert(data.message || 'Failed to load profile.', false);
        }
    } catch (error) {
        console.error('Error loading profile:', error);
        showAlert('Network error or failed to load profile.', false);
    }
}

async function saveUserProfile(event) {
    event.preventDefault();

    const preferences = {};
    preferences.main_concern = mainConcernSelect.value;
    preferences.coping_strategies = Array.from(copingStrategiesCheckboxes)
        .filter(checkbox => checkbox.checked)
        .map(checkbox => checkbox.value);

    try {
        const response = await makeAuthenticatedRequest(`${API_BASE_URL}/profile`, 'POST', { preferences });
        const data = await response.json();

        if (response.ok) {
            showAlert('Profile preferences saved successfully!', true);
        } else {
            showAlert(data.message || 'Failed to save profile preferences.', false);
        }
    } catch (error) {
        console.error('Error saving profile:', error);
        showAlert('Network error or failed to save profile.', false);
    }
}

// --- Mood Logging Logic ---
async function logSelectedMood(event) {
    const clickedButton = event.target;

    if (clickedButton.classList.contains('emoji-button') && clickedButton.dataset.mood) {
        const mood = clickedButton.dataset.mood;
        console.log('Selected mood:', mood);

        try {
            const response = await makeAuthenticatedRequest(`${API_BASE_URL}/mood`, 'POST', { mood });
            const data = await response.json();

            if (response.ok) {
                showAlert(data.message || `Your mood "${mood}" has been logged!`, true);
                clickedButton.classList.add('logged-feedback');
                setTimeout(() => {
                    clickedButton.classList.remove('logged-feedback');
                }, 500);
            } else {
                showAlert(data.message || 'Failed to log mood. Please try again.', false);
            }
        } catch (error) {
            console.error('Error logging mood:', error);
            showAlert('Network error or server unavailable during mood logging.', false);
        }
    }
}

// --- Mood Trend Visualization Logic ---
const moodDimensions = {
    'happy':      { wellbeing: 9, energy: 8, color: 'rgba(76, 175, 80, 0.8)' },
    'energized':  { wellbeing: 8, energy: 9, color: 'rgba(33, 150, 243, 0.8)' },
    'calm':       { wellbeing: 8, energy: 4, color: 'rgba(0, 150, 136, 0.8)' },
    'neutral':    { wellbeing: 5, energy: 5, color: 'rgba(158, 158, 158, 0.8)' },
    'frustrated': { wellbeing: 3, energy: 6, color: 'rgba(255, 152, 0, 0.8)' },
    'anxious':    { wellbeing: 3, energy: 7, color: 'rgba(255, 87, 34, 0.8)' },
    'sad':        { wellbeing: 2, energy: 3, color: 'rgba(63, 81, 181, 0.8)' },
    'overwhelmed':{ wellbeing: 2, energy: 4, color: 'rgba(121, 85, 72, 0.8)' },
    'angry':      { wellbeing: 1, energy: 8, color: 'rgba(244, 67, 54, 0.8)' },
    'tired':      { wellbeing: 1, energy: 1, color: 'rgba(96, 125, 139, 0.8)' }
};

// This function now just prepares the data for Chart.js.
// The actual rendering will be done by renderChart, which can be called for both small and expanded views.
function prepareChartData(moodLogs) {
    const labels = [];
    const wellbeingDataPoints = [];
    const energyDataPoints = [];

    const dailyAggregates = {};

    moodLogs.forEach(log => {
        const date = new Date(log.timestamp);
        const dateKey = date.toISOString().split('T')[0];
        const mood = log.mood_name;
        const dimensions = moodDimensions[mood] || moodDimensions['neutral'];

        if (!dailyAggregates[dateKey]) {
            dailyAggregates[dateKey] = { wellbeingSum: 0, energySum: 0, count: 0 };
        }
        dailyAggregates[dateKey].wellbeingSum += dimensions.wellbeing;
        dailyAggregates[dateKey].energySum += dimensions.energy;
        dailyAggregates[dateKey].count += 1;
    });

    const sortedDates = Object.keys(dailyAggregates).sort();

    sortedDates.forEach(dateKey => {
        const dailyData = dailyAggregates[dateKey];
        labels.push(dateKey);
        wellbeingDataPoints.push(dailyData.wellbeingSum / dailyData.count);
        energyDataPoints.push(dailyData.energySum / dailyData.count);
    });

    return { labels, wellbeingDataPoints, energyDataPoints };
}

// New function to render a chart on a given canvas
function renderChart(canvasElement, chartInstance, labels, wellbeingDataPoints, energyDataPoints) {
    const ctx = canvasElement.getContext('2d');

    if (chartInstance) {
        chartInstance.destroy();
    }

    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Wellbeing Score',
                    data: wellbeingDataPoints,
                    borderColor: 'rgba(76, 175, 80, 1)',
                    backgroundColor: 'rgba(76, 175, 80, 0.2)',
                    tension: 0.3,
                    fill: false,
                    pointBackgroundColor: 'rgba(76, 175, 80, 1)',
                    pointBorderColor: '#fff',
                    pointHoverRadius: 8,
                    pointHoverBackgroundColor: 'rgba(76, 175, 80, 1)',
                    pointHoverBorderColor: 'rgba(220,220,220,1)',
                    pointRadius: 5,
                    pointHitRadius: 10,
                },
                {
                    label: 'Energy Level',
                    data: energyDataPoints,
                    borderColor: 'rgba(33, 150, 243, 1)',
                    backgroundColor: 'rgba(33, 150, 243, 0.2)',
                    tension: 0.3,
                    fill: false,
                    pointBackgroundColor: 'rgba(33, 150, 243, 1)',
                    pointBorderColor: '#fff',
                    pointHoverRadius: 8,
                    pointHoverBackgroundColor: 'rgba(33, 150, 243, 1)',
                    pointHoverBorderColor: 'rgba(220,220,220,1)',
                    pointRadius: 5,
                    pointHitRadius: 10,
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    max: 10,
                    title: {
                        display: true,
                        text: 'Score (0-10)'
                    },
                    ticks: {
                        stepSize: 1,
                        callback: function(value, index, values) {
                            if (value === 0) return 'Very Low';
                            if (value === 5) return 'Neutral';
                            if (value === 10) return 'Very High';
                            return '';
                        }
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Date'
                    }
                }
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            return label + context.raw.toFixed(1);
                        }
                    }
                }
            }
        }
    });
    return chartInstance; // Return the new chart instance
}


async function loadMoodTrends() {
    try {
        const response = await makeAuthenticatedRequest(`${API_BASE_URL}/mood/history`, 'GET');
        const moodLogs = await response.json();

        if (response.ok) {
            if (moodLogs.length === 0) {
                showAlert('No mood logs yet. Log some moods to see your trends!', false);
                return;
            }

            // Store the raw moodLogs for potential reuse by the expanded chart
            loadedChartData = prepareChartData(moodLogs); 

            // Render the small chart
            myMoodChart = renderChart(moodChartCanvas, myMoodChart, 
                                      loadedChartData.labels, 
                                      loadedChartData.wellbeingDataPoints, 
                                      loadedChartData.energyDataPoints);

            showAlert('Mood trends loaded successfully.', true);

            // Scroll chart-wrapper to the rightmost end after drawing
            const chartWrapper = document.querySelector('.chart-wrapper');
            if (chartWrapper) {
                setTimeout(() => {
                    chartWrapper.scrollLeft = chartWrapper.scrollWidth;
                }, 100);
            }

        } else {
            showAlert(moodLogs.message || 'Failed to load mood trends.', false);
        }
    } catch (error) {
        console.error('Error loading mood trends:', error);
        showAlert('Network error or failed to load mood trends.', false);
    }
}


// --- Modal Functions (NEW) ---
function openChartModal() {
    if (!loadedChartData) {
        showAlert('No chart data to expand. Please log some moods first.', false);
        return;
    }
    chartModal.classList.add('active'); // Show the modal overlay

    // Render the expanded chart inside the modal
    myExpandedMoodChart = renderChart(expandedMoodChartCanvas, myExpandedMoodChart,
                                      loadedChartData.labels,
                                      loadedChartData.wellbeingDataPoints,
                                      loadedChartData.energyDataPoints);
    
    // Ensure expanded chart is scrolled to the right
    const modalChartContainer = document.querySelector('.modal-chart-container');
    if (modalChartContainer) {
        setTimeout(() => {
            modalChartContainer.scrollLeft = modalChartContainer.scrollWidth;
        }, 150); // Slightly longer delay for modal animation
    }
}

function closeChartModal() {
    chartModal.classList.remove('active'); // Hide the modal overlay
    if (myExpandedMoodChart) {
        myExpandedMoodChart.destroy(); // Destroy expanded chart to free resources
        myExpandedMoodChart = null;
    }
}


// --- Event Listeners ---

// Navigation clicks
navChat.addEventListener('click', (e) => { e.preventDefault(); showView(chatView); });

navMoodTrends.addEventListener('click', (e) => {
    e.preventDefault();
    if (isLoggedIn) {
        showView(moodTrendsView);
        loadMoodTrends(); // Load data and render chart when mood trends view is shown
    } else {
        showAlert('Please log in to view your mood trends.', false);
        showView(authView);
    }
});

navLogout.addEventListener('click', (e) => { e.preventDefault(); handleLogout(); });
navLoginRegister.addEventListener('click', (e) => { e.preventDefault(); showView(authView); });

// Profile navigation click to load data
navProfile.addEventListener('click', (e) => {
    e.preventDefault();
    if (isLoggedIn) {
        showView(profileView);
        loadUserProfile();
    } else {
        showAlert('Please log in to view your profile.', false);
        showView(authView);
    }
});

// Mood Selector click listener (using event delegation)
moodSelector.addEventListener('click', logSelectedMood);

// Auth form toggles
showRegisterLink.addEventListener('click', (e) => {
    e.preventDefault();
    loginSection.style.display = 'none';
    registerSection.style.display = 'block';
});
showLoginLink.addEventListener('click', (e) => {
    e.preventDefault();
    registerSection.style.display = 'none';
    loginSection.style.display = 'block';
});

// Form submissions
loginForm.addEventListener('submit', handleLogin);
registerForm.addEventListener('submit', handleRegister);
preferencesForm.addEventListener('submit', saveUserProfile);


// --- Chart Click Listener (NEW) ---
moodChartCanvas.addEventListener('click', openChartModal);
closeChartModalButton.addEventListener('click', closeChartModal);
// Close modal if user clicks outside the modal content directly on the overlay
chartModal.addEventListener('click', (e) => {
    if (e.target === chartModal) { // Only close if clicking the overlay, not content
        closeChartModal();
    }
});


// --- Initialization ---
document.addEventListener('DOMContentLoaded', checkLoginStatusOnLoad);

/**
 * Checks if a token exists in localStorage on page load to maintain login state.
 */
function checkLoginStatusOnLoad() {
    const token = localStorage.getItem('authToken');
    const storedUsername = localStorage.getItem('username');
    const storedUserId = localStorage.getItem('userId');

    if (token && storedUsername && storedUserId) {
        isLoggedIn = true;
        currentUsername = storedUsername;
        currentUserId = storedUserId;
        showAlert(`Welcome back, ${currentUsername}!`, true);
        updateNavVisibility();
        showView(chatView);
    } else {
        isLoggedIn = false;
        updateNavVisibility();
        showView(authView);
    }
}