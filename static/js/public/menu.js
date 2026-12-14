let allMeals = [];

document.addEventListener('DOMContentLoaded', function () {
    loadMenu();
});

async function loadMenu() {
    try {
        const response = await fetch('/api/get/all_meals');

        if ( response.ok ) {
            allMeals = await response.json();
            displayMenu(allMeals);
            updateFilters();
        } else {
            throw new Error('Failed to load menu');
        }

    } catch ( error ) {
        console.error('Error loading menu:', error);
        document.getElementById('menuLoading').innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-triangle"></i>
                <h3>Failed to load menu</h3>
                <p>Please try again later.</p>
            </div>
        `;
    }
}

function displayMenu(meals) {
    const menuLoading = document.getElementById('menuLoading');
    const menuItems = document.getElementById('menuItems');
    const noMeals = document.getElementById('noMeals');

    menuLoading.style.display = 'none';

    if ( meals.length === 0 ) {
        noMeals.style.display = 'block';
        menuItems.style.display = 'none';
        return;
    }

    // Group by meal time
    const groupedMeals = {};
    meals.forEach(meal => {
        const timeKey = meal.serve_time.toLowerCase();
        if ( !groupedMeals[timeKey] ) {
            groupedMeals[timeKey] = [];
        }
        groupedMeals[timeKey].push(meal);
    });

    // Time order
    const timeOrder = ['breakfast', 'lunch', 'dinner', 'snack'];

    let html = '';
    Object.keys(groupedMeals).sort((a, b) => {
        const aIndex = timeOrder.indexOf(a);
        const bIndex = timeOrder.indexOf(b);
        if ( aIndex === -1 && bIndex === -1 ) return a.localeCompare(b);
        if ( aIndex === -1 ) return 1;
        if ( bIndex === -1 ) return -1;
        return aIndex - bIndex;
    }).forEach(time => {
        const timeMeals = groupedMeals[time];
        const timeDisplay = time.charAt(0).toUpperCase() + time.slice(1);

        html += '<div class="menu-category" style="margin-bottom: 2.5rem;">';
        html += '<div class="category-header" style="margin-bottom: 1.5rem; padding-bottom: 0.5rem; border-bottom: 2px solid var(--border);">';
        html += '<h2 class="category-title" style="color: var(--text); font-size: 1.8rem; text-transform: capitalize;">' + timeDisplay + '</h2>';
        html += '</div>';
        html += '<div class="grid grid-3">';

        timeMeals.forEach(meal => {
            const imageHtml = meal.image ?
                '<img src="' + meal.image + '" alt="' + meal.name + '" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.style.display=\'none\'">' :
                '<i class="fas fa-utensils" style="font-size: 3rem; color: var(--text-muted);"></i>';

            html += '<div class="card">';
            html += '<div class="card-image" style="height: 160px; background: var(--bg-input); display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: var(--radius-sm); margin-bottom: 1rem;">' + imageHtml + '</div>';
            html += '<div class="card-body">';
            html += '<h3 class="text-lg fw-600 mb-1">' + meal.name + '</h3>';
            html += '<span class="badge badge-accent mb-2">' + meal.serve_class + '</span>';
            if ( meal.description ) {
                html += '<div class="text-sm text-secondary" style="line-height: 1.5; margin-bottom: 0.3rem;">' + meal.description + '</div>';
            }
            html += '<div class="text-xs text-muted text-uppercase">' + timeDisplay + '</div>';
            html += '</div>';
            html += '</div>';
        });

        html += '</div>';
        html += '</div>';
    });

    menuItems.innerHTML = html;
    menuItems.style.display = 'block';
    noMeals.style.display = 'none';
}

function updateFilters() {
    const classSelect = document.getElementById('classSelect');
    const timeSelect = document.getElementById('timeSelect');

    if ( !allMeals || allMeals.length === 0 ) {
        classSelect.innerHTML = '<option value="all">All Classes</option>';
        timeSelect.innerHTML = '<option value="all">All Times</option>';
        return;
    }

    // Collect unique classes
    const classes = [...new Set(allMeals.map(meal => meal.serve_class))];
    const classHierarchy = ["First", "Business", "Economy"];
    const orderedClasses = classHierarchy.filter(cls => classes.includes(cls));
    const otherClasses = classes.filter(cls => !classHierarchy.includes(cls)).sort();

    classSelect.innerHTML = '<option value="all">All Classes</option>';
    [...orderedClasses, ...otherClasses].forEach(className => {
        classSelect.innerHTML += '<option value="' + className + '">' + className + '</option>';
    });

    // Collect unique times
    const times = [...new Set(allMeals.map(meal => meal.serve_time))];
    const timeOrder = ['breakfast', 'lunch', 'dinner', 'snack'];
    const orderedTimes = times.sort((a, b) => {
        const aIndex = timeOrder.indexOf(a.toLowerCase());
        const bIndex = timeOrder.indexOf(b.toLowerCase());
        if ( aIndex === -1 && bIndex === -1 ) return a.localeCompare(b);
        if ( aIndex === -1 ) return 1;
        if ( bIndex === -1 ) return -1;
        return aIndex - bIndex;
    });

    timeSelect.innerHTML = '<option value="all">All Times</option>';
    orderedTimes.forEach(time => {
        const timeDisplay = time.charAt(0).toUpperCase() + time.slice(1);
        timeSelect.innerHTML += '<option value="' + time + '">' + timeDisplay + '</option>';
    });
}

function filterMenu() {
    const selectedClass = document.getElementById('classSelect').value;
    const selectedTime = document.getElementById('timeSelect').value;

    let filteredMeals = allMeals;

    // Filter by class with hierarchy
    if ( selectedClass !== 'all' ) {
        const classHierarchy = ["First", "Business", "Economy"];
        const selectedIndex = classHierarchy.indexOf(selectedClass);

        if ( selectedIndex !== -1 ) {
            const allowedClasses = classHierarchy.slice(selectedIndex);
            filteredMeals = filteredMeals.filter(meal =>
                                                     allowedClasses.includes(meal.serve_class)
            );
        } else {
            filteredMeals = filteredMeals.filter(meal => meal.serve_class === selectedClass);
        }
    }

    // Filter by time
    if ( selectedTime !== 'all' ) {
        filteredMeals = filteredMeals.filter(meal => meal.serve_time === selectedTime);
    }

    displayMenu(filteredMeals);
}