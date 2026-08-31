import './style.css'

const menuToggle = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');

if (menuToggle && navLinks) {
  menuToggle.addEventListener('click', () => {
    menuToggle.classList.toggle('active');
    navLinks.classList.toggle('active');
  });

  // Fecha o menu ao clicar em um link
  document.querySelectorAll('.nav-links a').forEach(link => {
    link.addEventListener('click', () => {
      menuToggle.classList.remove('active');
      navLinks.classList.remove('active');
    });
  });
}

document.querySelector('#contact-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button');
  const originalText = btn.textContent;
  
  // Coletas de dados
  const formData = new FormData(e.target);
  const data = Object.fromEntries(formData);
  
  // Desabilita botão durante envio
  btn.disabled = true;
  btn.textContent = 'Enviando...';

  const webhookUrl = 'https://discord.com/api/webhooks/1495100743089262752/oh8sGVD0cWZtEis7V-48vT6G93WtaLDaaRSnkFokQpja_uBibyTMdMvNGa3g-aKHV5Pd';

  const discordMessage = {
    content: "🚀 **Novo Lead Recebido - Athos Sistemas**",
    embeds: [{
      title: "Detalhes do Lead",
      color: 2845922, // Blue
      fields: [
        { name: "👤 Nome", value: data.nome, inline: true },
        { name: "📧 Email", value: data.email, inline: true },
        { name: "📱 WhatsApp", value: data.whatsapp, inline: true },
        { name: "🍕 Delivery", value: data.delivery, inline: true },
        { name: "📦 Pedidos/Dia", value: data.pedidos, inline: true },
        { name: "💻 Tem Computador?", value: data.computador, inline: true },
        { name: "💰 Faturamento", value: data.faturamento, inline: true }
      ],
      timestamp: new Date().toISOString()
    }]
  };

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(discordMessage)
    });

    if (response.ok) {
      // Abre o popup de sucesso
      const popup = document.getElementById('success-popup');
      popup.classList.add('active');
      e.target.reset();
    } else {
      throw new Error('Erro ao enviar para o Discord');
    }
  } catch (error) {
    console.error('Erro:', error);
    alert('Ops! Houve um erro ao enviar. Por favor, tente novamente ou entre em contato via Instagram.');
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
});

// Fechar Popup
document.getElementById('close-popup')?.addEventListener('click', () => {
  document.getElementById('success-popup').classList.remove('active');
});

// Smooth scroll para links internos
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    const href = this.getAttribute('href');
    if (href === '#') return;
    
    e.preventDefault();
    const target = document.querySelector(href);
    if (target) {
      target.scrollIntoView({
        behavior: 'smooth'
      });
    }
  });
});

// Efeito de rolagem no header
window.addEventListener('scroll', () => {
  const header = document.querySelector('header');
  if (header) {
    if (window.scrollY > 50) {
      header.style.boxShadow = '0 5px 20px rgba(0,0,0,0.1)';
      header.style.background = 'rgba(255, 255, 255, 0.98)';
    } else {
      header.style.boxShadow = 'none';
      header.style.background = 'rgba(255, 255, 255, 0.95)';
    }
  }
});

