import './style.css';

const DISCORD_WEBHOOK_URL =
  'https://discord.com/api/webhooks/1495100743089262752/oh8sGVD0cWZtEis7V-48vT6G93WtaLDaaRSnkFokQpja_uBibyTMdMvNGa3g-aKHV5Pd';

const menuToggle = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');
const detailsToggle = document.querySelector('#toggle-details');
const optionalFields = document.querySelector('#optional-fields');
const progressSteps = document.querySelectorAll('.progress-step');
const contactForm = document.querySelector('#contact-form');
const successPopup = document.querySelector('#success-popup');
const closePopup = document.querySelector('#close-popup');
const leadFeedback = document.querySelector('#lead-feedback');

function toggleDetails(forceOpen = null) {
  if (!optionalFields || !detailsToggle) return;

  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !optionalFields.classList.contains('is-open');
  optionalFields.classList.toggle('is-open', shouldOpen);
  detailsToggle.textContent = shouldOpen ? 'Ocultar detalhes opcionais' : 'Informar mais detalhes';

  progressSteps.forEach((step, index) => {
    step.classList.toggle('active', index === 0 || shouldOpen);
  });
}

function buildPayload(data) {
  return {
    content: '🚀 **Novo Lead Recebido - Athos Sistemas**',
    embeds: [
      {
        title: 'Detalhes do Lead',
        color: 2845922,
        fields: [
          { name: '👤 Nome', value: data.nome || 'Não informado', inline: true },
          { name: '📧 Email', value: data.email || 'Não informado', inline: true },
          { name: '📱 WhatsApp', value: data.whatsapp || 'Não informado', inline: true },
          { name: '🍕 Delivery', value: data.delivery || 'Não informado', inline: true },
          { name: '📦 Pedidos/Dia', value: data.pedidos || 'Não informado', inline: true },
          { name: '💻 Tem Computador?', value: data.computador || 'Não informado', inline: true },
          { name: '💰 Faturamento', value: data.faturamento || 'Não informado', inline: true },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

function setFeedback(element, message = '', type = 'error') {
  if (!element) return;
  if (!message) {
    element.textContent = '';
    element.classList.add('hidden');
    element.classList.remove('is-error', 'is-success');
    return;
  }

  element.textContent = message;
  element.classList.remove('hidden');
  element.classList.toggle('is-error', type === 'error');
  element.classList.toggle('is-success', type === 'success');
}

async function submitLead(event) {
  event.preventDefault();

  const button = event.target.querySelector('button[type="submit"]');
  const originalText = button?.textContent || 'Enviar';
  const formData = new FormData(event.target);
  const data = Object.fromEntries(formData);
  const payload = buildPayload(data);

  if (button) {
    button.disabled = true;
    button.textContent = 'Enviando...';
  }
  setFeedback(leadFeedback, '');

  try {
    const response = await fetch(DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error('Erro ao enviar para o Discord');
    }

    successPopup?.classList.add('active');
    event.target.reset();
    toggleDetails(false);
  } catch (error) {
    console.error('Erro:', error);
    setFeedback(leadFeedback, 'Não foi possível enviar agora. Tente novamente em instantes.');
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}

if (menuToggle && navLinks) {
  menuToggle.addEventListener('click', () => {
    menuToggle.classList.toggle('active');
    navLinks.classList.toggle('active');
  });

  document.querySelectorAll('.nav-links a').forEach((link) => {
    link.addEventListener('click', () => {
      menuToggle.classList.remove('active');
      navLinks.classList.remove('active');
    });
  });
}

detailsToggle?.addEventListener('click', () => toggleDetails());
contactForm?.addEventListener('submit', submitLead);
closePopup?.addEventListener('click', () => successPopup?.classList.remove('active'));

document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
  anchor.addEventListener('click', function handleScroll(event) {
    const targetId = this.getAttribute('href');
    if (targetId === '#') return;
    event.preventDefault();
    const target = document.querySelector(targetId);
    if (target) {
      target.scrollIntoView({
        behavior: 'smooth',
      });
    }
  });
});

window.addEventListener('scroll', () => {
  const header = document.querySelector('header');
  if (!header) return;

  if (window.scrollY > 50) {
    header.style.boxShadow = '0 5px 20px rgba(0,0,0,0.1)';
    header.style.background = 'rgba(255, 255, 255, 0.98)';
  } else {
    header.style.boxShadow = 'none';
    header.style.background = 'rgba(255, 255, 255, 0.95)';
  }
});
