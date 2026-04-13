// U-FILMS Platform Interactive Features
document.addEventListener('DOMContentLoaded', function() {
  
  // Bottom Navigation Active State
  const navItems = document.querySelectorAll('.nav-item');
  navItems.forEach((item, index) => {
    item.addEventListener('click', function() {
      navItems.forEach(nav => nav.classList.remove('active'));
      this.classList.add('active');
    });
  });

  // Set Home as active by default
  if (navItems.length > 0) {
    navItems[0].classList.add('active');
  }

  // Content Card Click Handler - Navigate to watch page
  const contentCards = document.querySelectorAll('.content-card');
  contentCards.forEach(card => {
    card.addEventListener('click', function() {
      window.location.href = 'watch.html';
    });
  });

  // Play Button - Navigate to watch page
  const playBtn = document.querySelector('.btn-play');
  if (playBtn) {
    playBtn.addEventListener('click', function() {
      window.location.href = 'watch.html';
    });
  }

  // My List Button
  const myListBtn = document.querySelector('.btn-mylist');
  if (myListBtn) {
    myListBtn.addEventListener('click', function() {
      alert('Added to My List!');
    });
  }

  // Info Button
  const infoBtn = document.querySelector('.btn-info');
  if (infoBtn) {
    infoBtn.addEventListener('click', function() {
      alert('More information about this content');
    });
  }

  // Search Navigation
  const navButtons = document.querySelectorAll('.nav-item');
  navButtons.forEach((btn, index) => {
    btn.addEventListener('click', function() {
      const sections = ['home', 'search', 'coming', 'downloads', 'profile'];
      console.log(`Navigating to ${sections[index]}`);
    });
  });

  // Watch Page Video Controls
  const playBtnCenter = document.getElementById('playBtn');
  const playPauseBtn = document.getElementById('playPauseBtn');
  
  if (playBtnCenter) {
    playBtnCenter.addEventListener('click', function() {
      playBtnCenter.style.display = 'none';
      if (playPauseBtn) {
        playPauseBtn.innerHTML = '<i class="bi bi-pause-fill"></i>';
      }
    });
  }

  if (playPauseBtn) {
    playPauseBtn.addEventListener('click', function() {
      const isPlaying = playPauseBtn.innerHTML.includes('pause');
      if (isPlaying) {
        playPauseBtn.innerHTML = '<i class="bi bi-play-fill"></i>';
        if (playBtnCenter) {
          playBtnCenter.style.display = 'flex';
        }
      } else {
        playPauseBtn.innerHTML = '<i class="bi bi-pause-fill"></i>';
      }
    });
  }
});
