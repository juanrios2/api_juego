// Atributos base de cada clase (nivel 1)
export const CLASES = {
  guerrero: { vida: 120, ataque: 14, defensa: 10, velocidad: 5 },
  mago: { vida: 80, ataque: 18, defensa: 4, velocidad: 7 },
  arquero: { vida: 95, ataque: 15, defensa: 6, velocidad: 10 },
};

export const MAX_PERSONAJES = 5;
export const NIVEL_MAXIMO = 10;

// Calcula los atributos según la clase y el nivel (+10% por cada nivel sobre el 1)
export function calcularAtributos(clase, nivel) {
  const base = CLASES[clase];
  const factor = 1 + (nivel - 1) * 0.1;
  return {
    vida: Math.round(base.vida * factor),
    ataque: Math.round(base.ataque * factor),
    defensa: Math.round(base.defensa * factor),
    velocidad: Math.round(base.velocidad * factor),
  };
}