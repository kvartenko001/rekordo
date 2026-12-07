import { useEffect, useState } from "react";

interface ColorScheme {
  primary: string;
  accent: string;
  background: string;
  foreground: string;
  card: string;
  border: string;
}

const predefinedSchemes: Record<string, ColorScheme> = {
  "green-tech": {
    primary: "84 100% 50%",
    accent: "84 100% 50%",
    background: "240 10% 3.9%",
    foreground: "0 0% 98%",
    card: "240 10% 3.9%",
    border: "240 3.7% 15.9%"
  },
  "ocean-blue": {
    primary: "199 89% 48%",
    accent: "199 89% 48%",
    background: "220 14% 5%",
    foreground: "0 0% 98%",
    card: "220 14% 8%",
    border: "220 13% 15%"
  },
  "sunset-orange": {
    primary: "25 95% 53%",
    accent: "25 95% 53%",
    background: "240 10% 3.9%",
    foreground: "0 0% 98%",
    card: "240 10% 3.9%",
    border: "240 3.7% 15.9%"
  },
  "purple-night": {
    primary: "271 81% 56%",
    accent: "271 81% 56%",
    background: "255 10% 3.9%",
    foreground: "0 0% 98%",
    card: "255 10% 3.9%",
    border: "255 3.7% 15.9%"
  },
  "crimson-red": {
    primary: "348 83% 47%",
    accent: "348 83% 47%",
    background: "240 10% 3.9%",
    foreground: "0 0% 98%",
    card: "240 10% 3.9%",
    border: "240 3.7% 15.9%"
  },
  "forest-green": {
    primary: "122 39% 49%",
    accent: "122 39% 49%",
    background: "240 10% 3.9%",
    foreground: "0 0% 98%",
    card: "240 10% 3.9%",
    border: "240 3.7% 15.9%"
  },
  "golden-yellow": {
    primary: "45 93% 47%",
    accent: "45 93% 47%",
    background: "240 10% 3.9%",
    foreground: "0 0% 98%",
    card: "240 10% 3.9%",
    border: "240 3.7% 15.9%"
  },
  "lilac-dream": {
    primary: "270 60% 70%",
    accent: "270 60% 70%",
    background: "270 10% 5%",
    foreground: "0 0% 98%",
    card: "270 10% 7%",
    border: "270 5% 18%"
  },
  "rose-pink": {
    primary: "330 81% 60%",
    accent: "330 81% 60%",
    background: "330 10% 4%",
    foreground: "0 0% 98%",
    card: "330 10% 6%",
    border: "330 5% 16%"
  },
  "midnight-blue": {
    primary: "220 80% 50%",
    accent: "220 80% 50%",
    background: "220 25% 5%",
    foreground: "0 0% 98%",
    card: "220 25% 7%",
    border: "220 15% 15%"
  },
  "monochrome": {
    primary: "0 0% 60%",
    accent: "0 0% 50%",
    background: "0 0% 5%",
    foreground: "0 0% 98%",
    card: "0 0% 8%",
    border: "0 0% 18%"
  }
};

export const applyColorScheme = (schemeId: string) => {
  const scheme = predefinedSchemes[schemeId];
  if (!scheme) return;

  // Remove existing custom scheme style if it exists
  const existingStyle = document.getElementById('custom-color-scheme');
  if (existingStyle) {
    existingStyle.remove();
  }

  // Calculate chart colors
  const [h, s, l] = scheme.primary.split(' ').map(v => parseInt(v.replace('%', '')));
  
  // Create a style tag that applies the color scheme
  const styleTag = document.createElement('style');
  styleTag.id = 'custom-color-scheme';
  styleTag.innerHTML = `
    :root,
    :root.dark,
    .dark {
      --primary: ${scheme.primary} !important;
      --accent: ${scheme.accent} !important;
      --ring: ${scheme.primary} !important;
      
      --sidebar-primary: ${scheme.primary} !important;
      --sidebar-ring: ${scheme.primary} !important;
      
      --chart-1: ${scheme.primary} !important;
      --chart-2: ${h} ${s}% ${Math.max(l - 10, 10)}% !important;
      --chart-3: ${h} ${s}% ${Math.min(l + 10, 90)}% !important;
      --chart-4: ${h} ${s}% ${Math.max(l - 20, 10)}% !important;
      --chart-5: ${h} ${s}% ${Math.min(l + 20, 90)}% !important;
    }
    
    /* Dark mode specific - text on colored backgrounds should be dark */
    :root.dark,
    .dark {
      --primary-foreground: 240 10% 3.9% !important;
      --accent-foreground: 240 10% 3.9% !important;
    }
    
    /* Light mode specific - text on colored backgrounds should be light */
    :root:not(.dark) {
      --primary-foreground: 0 0% 98% !important;
      --accent-foreground: 240 5.9% 10% !important;
    }
  `;
  
  document.head.appendChild(styleTag);
  
  // Store the scheme for later retrieval
  localStorage.setItem('colorScheme', schemeId);
};

export const applyThemeMode = (mode: 'light' | 'dark') => {
  console.log('Applying theme mode:', mode);
  const root = document.documentElement;
  
  if (mode === 'dark') {
    root.classList.add('dark');
    console.log('Dark class added, classes:', root.className);
  } else {
    root.classList.remove('dark');
    console.log('Dark class removed, classes:', root.className);
  }
  
  localStorage.setItem('themeMode', mode);
  
  // Force a repaint
  root.style.display = 'none';
  root.offsetHeight; // Trigger reflow
  root.style.display = '';
};

export const useColorScheme = () => {
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('dark');

  useEffect(() => {
    const savedScheme = localStorage.getItem("colorScheme");
    const savedMode = localStorage.getItem("themeMode") as 'light' | 'dark' || 'dark';
    
    if (savedScheme) {
      applyColorScheme(savedScheme);
    }
    
    applyThemeMode(savedMode);
    setThemeMode(savedMode);
  }, []);

  return { themeMode, setThemeMode };
};
