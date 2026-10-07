"use client";
import { useState, useEffect, useRef } from "react";
import {
  Box,
  Typography,
  TextField,
  Paper,
  IconButton,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Autocomplete,
  InputAdornment,
  RadioGroup,
  FormControlLabel,
  Radio,
  Chip,
  Switch
} from "@mui/material";
import { Buttons } from '../components/buttons';
import { useNotificationContext } from '../contexts/NotificationContext';
import { getPartDisplayName } from '../lib/part-display-name';
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ClearIcon from "@mui/icons-material/Clear";
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import Tooltip from '@mui/material/Tooltip';
import RefreshIcon from '@mui/icons-material/Refresh';
import ContentPasteSearchIcon from '@mui/icons-material/ContentPasteSearch';
import CloseIcon from '@mui/icons-material/Close';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';

// Додаю функцію для отримання запчастини з API
async function fetchPartByItemNumber(itemNumber: string) {
  if (!itemNumber) return null;
  const res = await fetch(`/api/parts?itemNumber=${encodeURIComponent(itemNumber)}&limit=1`);
  if (!res.ok) return null;
  const data = await res.json();
  if (data.parts && data.parts.length > 0) return data.parts[0];
  return null;
}

// Додаю функцію для нормалізації телефону
const normalizePhone = (phone: string | undefined | null) => {
  if (!phone || typeof phone !== 'string') return '';
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("380")) {
    return "+" + digits;
  } else if (digits.startsWith("0") && digits.length === 10) {
    return "+38" + digits;
  } else if (digits.length === 12 && digits.startsWith("38")) {
    return "+" + digits;
  } else if (digits.length === 9) {
    return "+380" + digits;
  }
  return phone.replace(/\s/g, "");
};

// Додаю функцію для збереження кейсу розпізнавання
function getTemplateStructure(input: string, final: any) {
  // Дуже простий шаблон: для кожного рядка визначаємо, чи містить воно exact value з final
  const lines = input.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const fields = ['phone','name','city','np'];
  return lines.map(line => {
    for (const f of fields) {
      if (final[f] && typeof final[f] === 'string' && final[f].length > 0 && line.includes(final[f])) {
        return f;
      }
    }
    return '';
  });
}
async function saveParseCase(input: string, parsed: any, final: any) {
  try {
    const template = getTemplateStructure(input, final);
    await fetch("/api/parse-cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input, parsed, final, template })
    });
  } catch (e) {
    // Можна додати повідомлення про помилку
  }
}

// Глобальний кеш для stopwords
let stopwordsSet: Set<string> | null = null;
async function getStopwordsSet() {
  if (stopwordsSet) return stopwordsSet;
  try {
    const res = await fetch('/lib/stopwords.json');
    const arr = await res.json();
    stopwordsSet = new Set((arr || []).map((w: string) => w.toLowerCase()));
    return stopwordsSet;
  } catch {
    stopwordsSet = new Set();
    return stopwordsSet;
  }
}

export default function TelegramPage() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Telegram - Каталог AT';
  }, []);
  
  const { showNotification } = useNotificationContext();
  const [parts, setParts] = useState<any[]>([]);
  const [openPartDialog, setOpenPartDialog] = useState(false);
  const [editingPart, setEditingPart] = useState<any | null>(null);
  // Вилучаю поле brandModel з partForm та з форми
  const [partForm, setPartForm] = useState({ id: "", name: "", price: "", priceUa: "", brand: "", model: "", donorNumber: "", availability: 0, side: "", position: "", oeNameApplied: false, selectedPriceType: "usd" as "usd" | "uah" });

  const [receiver, setReceiver] = useState({
    name: "",
    phone: "",
    city: "",
    np: "",
    insurance: "",
    cod: "",
    deliveryType: "Відділення", // нове поле
    prepay: "" // нове поле
  });

  const [message, setMessage] = useState("");
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const [dollarRate, setDollarRate] = useState<number | null>(null);
  const [insuranceEdited, setInsuranceEdited] = useState(false);
  const [prepayEdited, setPrepayEdited] = useState(false);
  const [codEdited, setCodEdited] = useState(false);
  const [openParseDialog, setOpenParseDialog] = useState(false);
  const [rawRecipientText, setRawRecipientText] = useState("");
  const [parsedRecipient, setParsedRecipient] = useState({ phone: "", name: "", city: "", np: "", deliveryType: 'Відділення' });
  const [isFopPaid, setIsFopPaid] = useState(false); // Додаю стан для перемикача ФОП
  const [selectedFop, setSelectedFop] = useState<string>(""); // Вибраний ФОП
  const [fopUsers, setFopUsers] = useState<any[]>([]); // Список активних ФОПів
  const [isSelfPickup, setIsSelfPickup] = useState(false); // Додаю стан для перемикача самовивізу

  // Відновлення з localStorage
  useEffect(() => {
    const savedParts = localStorage.getItem("tg_parts");
    const savedReceiver = localStorage.getItem("tg_receiver");
    const savedMessage = localStorage.getItem("tg_message");
    if (savedParts) setParts(JSON.parse(savedParts));
    if (savedReceiver) {
      const parsed = JSON.parse(savedReceiver);
      setReceiver(r => ({ ...r, ...parsed, deliveryType: parsed.deliveryType || "Відділення" }));
    }
    if (savedMessage) setMessage(savedMessage);
  }, []);
  // Збереження у localStorage
  useEffect(() => { localStorage.setItem("tg_parts", JSON.stringify(parts)); }, [parts]);
  useEffect(() => { localStorage.setItem("tg_receiver", JSON.stringify(receiver)); }, [receiver]);
  useEffect(() => { localStorage.setItem("tg_message", message); }, [message]);

  // Отримуємо курс долара при завантаженні сторінки
  useEffect(() => {
    fetch('/api/dollar-rate')
      .then(res => res.json())
      .then(data => setDollarRate(data.rate))
      .catch(() => setDollarRate(null));
  }, []);

  // Отримуємо відправників (ФОПів) при завантаженні сторінки
  useEffect(() => {
    fetch('/api/senders')
      .then(res => res.json())
      .then(data => {
        if (data.senders) {
          setFopUsers(data.senders);
        }
      })
      .catch(() => setFopUsers([]));
  }, []);

  // Автоматичне оновлення страховки при зміні parts або курсу, якщо користувач не редагував вручну
  useEffect(() => {
    if (!insuranceEdited && parts.length > 0) {
      const sum = parts.reduce((acc, p) => {
        if (p.selectedPriceType === "uah") {
          return acc + (parseFloat(p.priceUa) || 0);
        } else {
          return acc + (parseFloat(p.price) || 0) * (dollarRate || 1);
        }
      }, 0);
      if (sum > 0) {
        // Округлення до більшого кратного 5
        let insurance = Math.ceil(sum);
        insurance = Math.ceil(insurance / 5) * 5;
      setReceiver(r => ({ ...r, insurance: insurance ? String(insurance) : "" }));
      } else {
        setReceiver(r => ({ ...r, insurance: "" }));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, dollarRate]);

  // Автоматичне оновлення передоплати/наложки при зміні страховки
  useEffect(() => {
    const insurance = parseFloat(receiver.insurance) || 0;
    const cod = parseFloat(receiver.cod) || 0;
    const prepay = parseFloat(receiver.prepay) || 0;
    // Якщо користувач редагує передоплату — наложка = страховка - передоплата
    if (prepayEdited) {
      const newCod = Math.max(insurance - prepay, 0);
      setReceiver(r => ({ ...r, cod: newCod ? String(newCod) : "" }));
    } else if (codEdited) {
      // Якщо редагує наложку — передоплата = страховка - наложка
      const newPrepay = Math.max(insurance - cod, 0);
      setReceiver(r => ({ ...r, prepay: newPrepay ? String(newPrepay) : "" }));
    } else {
      // Якщо нічого не редагує — обидва порожні
      setReceiver(r => ({ ...r, prepay: "", cod: "" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receiver.insurance]);

  // Оновлювати наложку при зміні передоплати
  useEffect(() => {
    if (prepayEdited) {
      const insurance = parseFloat(receiver.insurance) || 0;
      const prepay = parseFloat(receiver.prepay) || 0;
      const newCod = Math.max(insurance - prepay, 0);
      setReceiver(r => ({ ...r, cod: newCod ? String(newCod) : "" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receiver.prepay]);

  // Оновлювати передоплату при зміні наложки
  useEffect(() => {
    if (codEdited) {
      const insurance = parseFloat(receiver.insurance) || 0;
      const cod = parseFloat(receiver.cod) || 0;
      const newPrepay = Math.max(insurance - cod, 0);
      setReceiver(r => ({ ...r, prepay: newPrepay ? String(newPrepay) : "" }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [receiver.cod]);

  // Динамічне автозаповнення при зміні номера товару
  useEffect(() => {
    if (!partForm.id) {
      setPartForm(f => ({ ...f, name: "", price: "", priceUa: "", brand: "", model: "", donorNumber: "", availability: 0, side: "", position: "", oeNameApplied: false, selectedPriceType: "usd" }));
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const currentId = partForm.id;
    debounceRef.current = setTimeout(async () => {
      const found = await fetchPartByItemNumber(currentId);
      if (found) {
        const freeAvailability = found.availability?.free || 0;
        const priceUsd = String(found.price ?? "");
        const priceUa = dollarRate && found.price ? Math.ceil((found.price * dollarRate) / 5) * 5 : "";
        // Якщо назва з OE бази або не має side/position - використовуємо getPartDisplayName
        // Якщо назва вже має side/position - беремо як є без дублювання
        const displayName = found.oeNameApplied || (!found.side && !found.position)
          ? getPartDisplayName(found)
          : (found.nameUa || found.name || "");
        setPartForm(f => f.id === currentId ? {
          id: currentId,
          name: displayName,
          price: priceUsd,
          priceUa: String(priceUa),
          brand: found.brand || "",
          model: found.model || "",
          donorNumber: found.donorNumber || "",
          availability: freeAvailability,
          side: found.side || "",
          position: found.position || "",
          oeNameApplied: found.oeNameApplied || false,
          selectedPriceType: "usd"
        } : f);
      } else {
        setPartForm(f => f.id === currentId ? {
          id: currentId,
          name: "",
          price: "",
          priceUa: "",
          brand: "",
          model: "",
          donorNumber: "",
          availability: 0,
          side: "",
          position: "",
          oeNameApplied: false,
          selectedPriceType: "usd"
        } : f);
      }
    }, 200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partForm.id, dollarRate]);

  // Автоматична генерація повідомлення при зміні parts/receiver
  useEffect(() => {
    handleGenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, receiver, isFopPaid, selectedFop, isSelfPickup]);

  useEffect(() => {
    if (!rawRecipientText) {
      setParsedRecipient({ phone: '', name: '', city: '', np: '', deliveryType: 'Відділення' });
      return;
    }
    let cancelled = false;
    // Оголошую змінні для всього useEffect
    let name = '';
    let phone = '';
    let city = '';
    let np = '';
    let deliveryType = 'Відділення';
    let email = '';
    (async () => {
      const stopWords = await getStopwordsSet();
      try {
        const res = await fetch('/api/parse-cases/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: rawRecipientText })
        });
        const data = await res.json();
        console.log('Parse cases result:', data);
        if (data.ok && data.case && data.template && Array.isArray(data.case.template)) {
          // --- Парсинг за шаблоном з унікальністю слів між полями ---
          const lines = rawRecipientText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
          const template = data.case.template;
          const result: any = { phone: '', name: '', city: '', np: '', deliveryType: 'Відділення' };
          const usedWords = new Set<string>();
          const stopWords = await getStopwordsSet();
          console.log('Template parsing - lines:', lines, 'template:', template);
          template.forEach((field: string, idx: number) => {
            if (!field || !lines[idx]) return;
            const words = lines[idx].split(/\s+/).filter(Boolean);
            // Вибираємо лише ті слова, які ще не використані і не є службовими
            const uniqueWords = words.filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            if (uniqueWords.length) {
              result[field] = uniqueWords.join(' ');
              uniqueWords.forEach(w => usedWords.add(w));
            } else {
              // Якщо унікальних слів немає, поле порожнє (НЕ підставляти нічого з шаблону)
              result[field] = '';
            }
          });
          console.log('Template parsing result:', result);
          // Очищення номера відділення від адреси
          if (result.np && !/^\d+$/.test(result.np)) {
            const m = result.np.match(/відділення\s*№?\s*(\d+)/i);
            if (m) {
              result.np = m[1];
            } else {
              const m2 = result.np.match(/№\s*(\d+)/i);
              if (m2) {
                result.np = m2[1];
              }
            }
          }
          // Якщо шаблонний парсер не розпізнав достатньо полів - використовуємо fallback
          const filledFields = [result.phone, result.name, result.city, result.np].filter(Boolean).length;
          if (filledFields < 2) {
            console.log('Template parser failed, using fallback');
            // Не return, продовжуємо до fallback
          } else {
            if (!cancelled) setParsedRecipient(result);
            return;
          }
        }
        // ВИДАЛЕНО: Ця логіка повертала старі дані з бази, які не відповідали поточному тексту
        // if (data.ok && data.case && data.case.final && data.score >= 0.8) {
        //   const final = { ...data.case.final };
        //   console.log('High score result:', final);
        //   // Очищення номера відділення від адреси
        //   if (final.np && !/^\d+$/.test(final.np)) {
        //     const m = final.np.match(/відділення\s*№?\s*(\d+)/i);
        //     if (m) {
        //       final.np = m[1];
        //     } else {
        //       const m2 = final.np.match(/№\s*(\d+)/i);
        //       if (m2) {
        //         final.np = m2[1];
        //       }
        //     }
        //   }
        //   if (!cancelled) setParsedRecipient(final);
        //   return;
        // }
      } catch (e) {
        console.log('Parse cases error:', e);
      }
      if (cancelled) return;
      // fallback-парсинг (старий парсер)
      console.log('Using fallback parser');
      const lines = rawRecipientText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      console.log('Fallback lines:', lines);
      const usedWords = new Set<string>();
      // 1. Телефон - покращено для форматів з дужками та дефісами
      if (!phone) {
        // Спочатку шукаємо в повному форматі з символами
        let m = rawRecipientText.match(/\+38\s*\(\d{3}\)\s*\d{3}-\d{2}-\d{2}/);
        if (m) {
          phone = m[0].replace(/[^\d+]/g, '');
          phone.split(/\s+/).forEach(w => usedWords.add(w));
        } else {
          // Потім шукаємо стандартні формати
          m = rawRecipientText.match(/\+?3?8?0\d{9}|\+?\d{10,13}/);
          if (m) {
            phone = m[0].replace(/[^\d+]/g, '').replace(/^380/, '+380');
            phone.split(/\s+/).forEach(w => usedWords.add(w));
          }
        }
      } else {
        phone.split(/\s+/).forEach(w => usedWords.add(w));
      }
      console.log('Fallback phone:', phone);
      // 2. ПІБ
      if (!name) {
        let m = rawRecipientText.match(/[А-ЯІЇЄ][а-яіїє']+ [А-ЯІЇЄ][а-яіїє']+( [А-ЯІЇЄ][а-яіїє']+)?/);
        if (m) {
          // Вибираємо лише унікальні слова
          const words = m[0].split(/\s+/).filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
          name = words.join(' ');
          words.forEach(w => usedWords.add(w));
        }
      } else {
        name.split(/\s+/).forEach(w => usedWords.add(w));
      }
      console.log('Fallback name:', name);
      // 3. Місто - тепер розпізнає і з "м.", і без, але уникає назв вулиць
      if (!city) {
        // Спочатку шукаємо в окремих рядках
        for (const l of lines) {
          // Перевіряємо, чи це рядок містить назву міста (не містить "вул", "відділення" тощо)
          if (l.match(/^(?:м\.\s*)?[А-ЯІЇЄ][а-яіїє]+(?:\s+[А-ЯІЇЄ][а-яіїє]+)*$/) && !l.match(/вул|відділення|№/i)) {
            const words = l.split(/\s+/).filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            if (words.length > 0) {
              city = words.join(' ');
              words.forEach(w => usedWords.add(w));
              break;
            }
          }
        }
        // Якщо не знайдено в рядках - шукаємо у всьому тексті
        if (!city) {
          let m = rawRecipientText.match(/(?:м\.\s*)?([А-ЯІЇЄ][а-яіїє]+(?:\s+[А-ЯІЇЄ][а-яіїє]+)*)(?:\s*[,:]|$)/i);
          if (!m) {
            m = rawRecipientText.match(/м\.\s*[^,\n]+(\([^\)]+\))?/i);
          }
          if (m) {
            // Якщо перший варіант з захопленням групи
            const cityName = m[1] || m[0];
            const words = cityName.split(/\s+/).filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            city = words.join(' ');
            words.forEach(w => usedWords.add(w));
          }
        }
      } else {
        city.split(/\s+/).forEach(w => usedWords.add(w));
      }
      console.log('Fallback city:', city);
      // 4. Відділення - покращено для форматів "Відділення № 113", "№ 113", "№113", навіть з адресою
      if (!np) {
        // Спочатку шукаємо в окремих рядках типу "Відділення № 113: вул. Мельницька, 29"
        for (const l of lines) {
          const m = l.match(/відділення\s*№?\s*(\d+)/i);
          if (m) {
            const words = [m[1]].filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            np = words.join(' ');
            words.forEach(w => usedWords.add(w));
            break;
          }
        }
        // Якщо не знайдено в рядках - шукаємо у всьому тексті
        if (!np) {
          let m = rawRecipientText.match(/відділення\s*№?\s*(\d+)/i);
          if (m) {
            const words = [m[1]].filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            np = words.join(' ');
            words.forEach(w => usedWords.add(w));
          } else {
            m = rawRecipientText.match(/№\s*(\d+)/i);
            if (m) {
              const words = [m[1]].filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
              np = words.join(' ');
              words.forEach(w => usedWords.add(w));
            }
          }
        }
      } else {
        np.split(/\s+/).forEach(w => usedWords.add(w));
      }
      console.log('Fallback np:', np);
      // --- Кінець fallback-логіки ---
      // Спроба розділити місто і номер відділення, якщо вони разом
      let cityMatchFinal = (city || '').match(/^(.+?)\s+(\d{1,4})$/);
      if (cityMatchFinal) {
        city = cityMatchFinal[1].trim();
        np = cityMatchFinal[2];
      } else {
        cityMatchFinal = (name || '').match(/^([А-ЯІЇЄа-яіїє'\- ]+)\s+(\d{1,4})$/);
        if (cityMatchFinal) {
          city = cityMatchFinal[1].trim();
          np = cityMatchFinal[2];
          name = name.replace(/\s+\d{1,4}$/, '').trim();
        }
      }
      // Якщо місто і номер відділення не знайдені - шукаємо в окремих рядках
      if (!city && !np) {
        for (const l of lines) {
          const m = l.match(/^([А-ЯІЇЄа-яіїє'\- ]+)\s+(\d{1,4})$/);
          if (m) {
            const wordsCity = m[1].split(/\s+/).filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            city = wordsCity.join(' ');
            wordsCity.forEach(w => usedWords.add(w));
            const wordsNp = [m[2]].filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            np = wordsNp.join(' ');
            wordsNp.forEach(w => usedWords.add(w));
            break;
          }
        }
      }
      if (city && name) {
        name = name.replace(new RegExp(`\\s*${city}$`), '').trim();
      }
      if (np && name) {
        name = name.replace(new RegExp(`\\s*${np}$`), '').trim();
      }
      // Якщо np містить адресу (наприклад, "Відділення № 113: вул. Мельницька, 29") - витягуємо лише номер
      if (np && !/^\d+$/.test(np)) {
        const m = np.match(/відділення\s*№?\s*(\d+)/i);
        if (m) {
          np = m[1];
        } else {
          const m2 = np.match(/№\s*(\d+)/i);
          if (m2) {
            np = m2[1];
          }
        }
      }
      console.log('Fallback final result:', { phone: normalizePhone(phone), name, city, np: np.replace(/^0+/g, '') || np, deliveryType });
      setParsedRecipient({ phone: normalizePhone(phone), name, city, np: np.replace(/^0+/g, '') || np, deliveryType });
    })();
    return () => { cancelled = true; };
  }, [rawRecipientText]);

  const handleAddPart = () => {
    setEditingPart(null);
    setPartForm({ id: "", name: "", price: "", priceUa: "", brand: "", model: "", donorNumber: "", availability: 0, side: "", position: "", oeNameApplied: false, selectedPriceType: "usd" });
    setOpenPartDialog(true);
  };

  const handleEditPart = (part: any, idx: number) => {
    setEditingPart({ ...part, idx });
    setPartForm({ id: part.id, name: part.name, price: part.price, priceUa: part.priceUa || "", brand: part.brand || "", model: part.model || "", donorNumber: part.donorNumber || "", availability: part.availability || 0, side: part.side || "", position: part.position || "", oeNameApplied: part.oeNameApplied || false, selectedPriceType: part.selectedPriceType || "usd" });
    setOpenPartDialog(true);
  };

  const handleSavePart = () => {
    // Перевірка наявності для нових запчастин
    if (!editingPart && partForm.availability === 0) {
      showNotification('Ця запчастина відсутня на складі (наявність: 0). Неможливо додати до замовлення.', 'error');
      return;
    }
    
    const partToSave = {
      ...partForm,
      price: partForm.price,
      priceUa: partForm.priceUa,
      selectedPriceType: partForm.selectedPriceType
    };
    
    if (editingPart) {
      const updated = [...parts];
      updated[editingPart.idx] = partToSave;
      setParts(updated);
    } else {
      setParts([...parts, partToSave]);
    }
    setOpenPartDialog(false);
  };

  const handleDeletePart = (idx: number) => {
    const updated = parts.filter((_, i) => i !== idx);
    setParts(updated);
    if (updated.length === 0) {
      setReceiver(r => ({ ...r, insurance: "" }));
    }
  };

  const formatPhone = (phone: string) => {
    // Завжди формат: 097-123-4567
    let digits = phone.replace(/\D/g, "");
    if (digits.startsWith("380")) digits = digits.slice(3);
    if (digits.startsWith("0")) digits = digits;
    else if (digits.length === 9) digits = "0" + digits; // якщо без 0
    if (digits.length === 10) {
      return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    }
    return phone;
  };

  const handleGenerate = () => {
    let msg = "";
    const lines: string[] = [];
    // Марка та модель
    if (parts.length && parts[0].brand && parts[0].model) {
      lines.push(`${parts[0].brand} ${parts[0].model}`);
      lines.push("");
    }
    // Запчастини
    if (parts.length) {
      parts.forEach(p => {
        const donorNumber = p.donorNumber;
        // Не додаємо сторону, якщо назва прийшла з OE бази
        const sideText = p.oeNameApplied ? '' : [p.position, p.side].filter(Boolean).join(' ');
        const priceDisplay = p.selectedPriceType === "uah" 
          ? (p.priceUa ? ` ${p.priceUa}грн` : "") 
          : (p.price ? ` $${p.price}` : "");
        lines.push(
          `${p.id ? `**${p.id}** ` : ""}${p.name.trim()}${sideText ? ` ${sideText}` : ''}${donorNumber ? ` (vin-${donorNumber})` : ''}${priceDisplay}`
        );
      });
      lines.push("");
    }
    // Контакти
    if (receiver.phone) lines.push(formatPhone(receiver.phone));
    if (receiver.name) lines.push(`**${receiver.name.trim()}**`);
    if (receiver.city) lines.push(receiver.city);
    if (receiver.np) {
      if (receiver.deliveryType === "Адресна") {
        lines.push(`НП Адресна: ${receiver.np}`);
      } else {
        let npLine = `НП ${receiver.np}`;
        if (receiver.deliveryType === "Поштомат") npLine += " (поштомат)";
        lines.push(npLine);
      }
    }
    // Порожній рядок перед страховкою/наложкою/самовивізом, якщо є хоч одне з них
    if (receiver.insurance || receiver.cod || isSelfPickup) lines.push("");
    
    // Логіка для самовивізу
    if (isSelfPickup) {
      const totalPartsPrice = parts.reduce((acc, p) => acc + (parseFloat(p.price) || 0), 0);
      if (receiver.insurance) {
        lines.push(`Самовивіз ${receiver.insurance}грн`);
      } else if (totalPartsPrice > 0) {
        lines.push(`Самовивіз $${totalPartsPrice}`);
      } else {
        lines.push(`Самовивіз`);
      }
    } else {
      // Звичайна логіка для страховки/наложки
    if (receiver.insurance) lines.push(`Страховка ${receiver.insurance}грн`);
    if (receiver.cod) lines.push(`Наложка ${receiver.cod}грн`);
    }
    // Додаю цитату про ФОП, якщо увімкнено
    if (isFopPaid) {
      lines.push('');
      const fopUser = fopUsers.find(u => u._id === selectedFop || u.name === selectedFop);
      const fopName = fopUser ? fopUser.name : selectedFop;
      // Видаляємо слово "ФОП" з початку та кінця імені, оскільки воно вже є в фразі
      const cleanFopName = fopName.replace(/^ФОП\s*/i, '').replace(/\s*ФОП$/i, '').trim();
      lines.push(`Оплачено на ФОП ${cleanFopName}`);
    }
    // Обрізаємо пробіли в кінці кожного рядка
    msg = lines.map(line => line.trimEnd()).join("\n").trim();
    msg = msg.replace(/\\s*>/g, '>'); // видаляє пробіли перед >
    setMessage(msg);
  };

  const handleClearReceiver = () => {
    setReceiver({ name: "", phone: "", city: "", np: "", insurance: "", cod: "", deliveryType: "Відділення", prepay: "" });
    setInsuranceEdited(false);
    setPrepayEdited(false);
    setCodEdited(false);
    
    // Показуємо повідомлення про очищення
    showNotification('Дані отримувача очищено', 'info');
  };

  const handleClearAll = () => {
    setParts([]);
    setReceiver({ name: "", phone: "", city: "", np: "", insurance: "", cod: "", deliveryType: "Відділення", prepay: "" });
    setIsFopPaid(false);
    setIsSelfPickup(false);
    setMessage("");
    localStorage.removeItem("tg_parts");
    localStorage.removeItem("tg_receiver");
    localStorage.removeItem("tg_message");
    
    // Показуємо повідомлення про очищення
    showNotification('Всі дані очищено', 'info');
  };

  // Перевірка: чи можна додати цю запчастину (уникати дублювання, якщо в наявності лише 1)
  const canAddPart = () => {
    if (!partForm.id) return false;
    if (editingPart) return true; // Дозволяємо зберігати при редагуванні
    
    // Перевірка наявності для нових запчастин
    if (partForm.availability === 0) {
      return false;
    }
    
    // Знаходимо, скільки вже додано з цим id
    const count = parts.filter(p => p.id === partForm.id).length;
    // Якщо вже є така запчастина і вона лише одна в наявності — не можна додати
    if (count > 0 && partForm.price !== "") {
      return false;
    }
    return true;
  };

  // Якщо користувач редагує страховку вручну, більше не оновлюємо автоматично
  const handleInsuranceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInsuranceEdited(true);
    // Дозволяємо тільки цифри
    const value = e.target.value.replace(/[^\d]/g, '');
    setReceiver(r => ({ ...r, insurance: value }));
  };

  // Обробники змін
  const handlePrepayChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPrepayEdited(true);
    setCodEdited(false);
    // Дозволяємо тільки цифри
    const value = e.target.value.replace(/[^\d]/g, '');
    setReceiver(r => ({ ...r, prepay: value }));
  };
  const handleCodChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCodEdited(true);
    setPrepayEdited(false);
    // Дозволяємо тільки цифри
    const value = e.target.value.replace(/[^\d]/g, '');
    setReceiver(r => ({ ...r, cod: value }));
  };

  // Розрахунок курсу для chip
  const sumParts = parts.reduce((acc, p) => acc + (parseFloat(p.price) || 0), 0);
  const insuranceValue = parseFloat(receiver.insurance) || 0;
  const insuranceRate = sumParts > 0 ? (insuranceValue / sumParts) : null;

  const formatNumber = (value: string) => value.replace(/^0+(\d)/, '$1');

  const phoneDigits = receiver.phone.replace(/\D/g, "");
  const phoneError = phoneDigits.length > 0 && phoneDigits.length < 9;

  const npCityLookup = async (query: string) => {
    const res = await fetch('/api/np-city-lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });
    const data = await res.json();
    if (data.cities && data.cities.length > 0) return data.cities[0];
    return null;
  };
  const npWarehouseLookup = async (cityRef: string, number: string) => {
    const res = await fetch('/api/np-warehouse-lookup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cityRef, number })
    });
    const data = await res.json();
    return data.warehouse || null;
  };
  const lastCheckedCity = useRef('');
  const lastCheckedNumber = useRef('');
  useEffect(() => {
    if (!parsedRecipient.city) return;
    // Перевіряємо місто через API Нової Пошти
    if (parsedRecipient.city === lastCheckedCity.current) return;
    lastCheckedCity.current = parsedRecipient.city;
    (async () => {
      const city = await npCityLookup(parsedRecipient.city);
      if (city) {
        setParsedRecipient(r => ({ ...r, city: city.Description }));
        // Якщо є номер відділення — перевіряємо його
        if (parsedRecipient.np && /^[0-9]{1,4}$/.test(parsedRecipient.np)) {
          if (parsedRecipient.np === lastCheckedNumber.current) return;
          lastCheckedNumber.current = parsedRecipient.np;
          const wh = await npWarehouseLookup(city.Ref, parsedRecipient.np);
          if (wh) {
            setParsedRecipient(r => ({ ...r, np: wh.Description }));
          }
        }
      }
    })();
  }, [parsedRecipient.city, parsedRecipient.np]);

  return (
    <Box
      sx={{
        minHeight: 'auto',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        backgroundColor: 'background.default',
        py: 2,
        px: 2,
      }}
    >
      <Paper elevation={4} sx={{ p: { xs: 2, sm: 4 }, width: '100%', maxWidth: 1200, borderRadius: 3, mx: 'auto', backgroundColor: 'background.paper' }}>
        <Typography variant="h5" gutterBottom fontWeight={600} align="center">
          Генератор повідомлень для Telegram
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
          <Box sx={{ p: 0, boxShadow: 'none', background: 'none', position: 'relative', order: { xs: 2, md: 1 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>Дані отримувача</Typography>
              <Tooltip title="Очистити дані отримувача">
                <IconButton size="small" onClick={handleClearReceiver} sx={{ color: 'error.main', mr: 1 }}>
                  <ClearIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Розпізнати з тексту">
                <IconButton size="small" onClick={() => setOpenParseDialog(true)}>
                  <ContentPasteSearchIcon />
                </IconButton>
              </Tooltip>
            </Box>
            <TextField
            label="Телефон"
            value={receiver.phone}
            onChange={e => {
              let v = e.target.value.replace(/[^\d+]/g, "");
              if (v.length > 13) v = v.slice(0, 13);
              setReceiver(r => ({ ...r, phone: v }));
            }}
            fullWidth
            margin="dense"
            inputProps={{ maxLength: 13, pattern: '[+0-9]*', inputMode: 'tel' }}
            error={phoneError}
            helperText={phoneError ? "Мінімум 9 цифр" : ""}
            InputProps={{
              endAdornment: receiver.phone && (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setReceiver(r => ({ ...r, phone: "" }))}>
                    <ClearIcon />
                  </IconButton>
                </InputAdornment>
              )
            }}
          />
          <TextField label="ПІБ" value={receiver.name} onChange={e => setReceiver(r => ({ ...r, name: e.target.value }))} fullWidth margin="dense" InputProps={{
            endAdornment: receiver.name && (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => setReceiver(r => ({ ...r, name: "" }))}>
                  <ClearIcon />
                </IconButton>
              </InputAdornment>
            )
          }} />
          <TextField label="Місто" value={receiver.city} onChange={e => setReceiver(r => ({ ...r, city: e.target.value }))} fullWidth margin="dense" InputProps={{
            endAdornment: receiver.city && (
              <InputAdornment position="end">
                <IconButton size="small" onClick={() => setReceiver(r => ({ ...r, city: "" }))}>
                  <ClearIcon />
                </IconButton>
              </InputAdornment>
            )
          }} />
          <TextField
            label={
              receiver.deliveryType === "Відділення"
                ? "Нова Пошта (відділення)"
                : receiver.deliveryType === "Поштомат"
                ? "Нова Пошта (поштомат)"
                : "Нова Пошта (адреса)"
            }
            value={receiver.np}
            onChange={e => {
              let v = e.target.value;
              if (receiver.deliveryType !== "Адресна") {
                v = v.replace(/\D/g, "");
              }
              setReceiver(r => ({ ...r, np: v }));
            }}
            fullWidth
            margin="dense"
            inputProps={
              receiver.deliveryType !== "Адресна"
                ? { inputMode: "numeric", pattern: "[0-9]*" }
                : { inputMode: "text" }
            }
            InputProps={{
              endAdornment: receiver.np && (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setReceiver(r => ({ ...r, np: "" }))}>
                    <ClearIcon />
                  </IconButton>
                </InputAdornment>
              )
            }}
          />
          <RadioGroup
            row
            value={receiver.deliveryType}
            onChange={e => setReceiver(r => ({ ...r, deliveryType: e.target.value }))}
            sx={{ mb: 1, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}
          >
            <FormControlLabel value="Відділення" control={<Radio />} label="Відділення" />
            <FormControlLabel value="Поштомат" control={<Radio />} label="Поштомат" />
            <FormControlLabel value="Адресна" control={<Radio />} label="Адресна" />
          </RadioGroup>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexDirection: { xs: 'column', sm: 'row' } }}>
            <TextField
              label="Страховка, грн"
              value={receiver.insurance}
              onChange={handleInsuranceChange}
              fullWidth
              margin="dense"
              inputProps={{ inputMode: 'numeric', pattern: '[0-9]*' }}
            />
            <TextField
              label="Наложка, грн"
              value={formatNumber(receiver.cod || "")}
              onChange={handleCodChange}
              fullWidth
              margin="dense"
              inputProps={{ inputMode: 'numeric', pattern: '[0-9]*' }}
            />
            <TextField
              label="Передоплата, грн"
              value={formatNumber(receiver.prepay || "")}
              onChange={handlePrepayChange}
              fullWidth
              margin="dense"
              inputProps={{ inputMode: 'numeric', pattern: '[0-9]*' }}
            />
          </Box>
          {/* Курс і іконки в одному рядку під цими полями */}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, flexDirection: { xs: 'column', sm: 'row' }, gap: { xs: 1, sm: 0 } }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, width: { xs: '100%', sm: 'auto' } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
                <FormControlLabel
                  control={<Switch checked={isFopPaid} onChange={e => setIsFopPaid(e.target.checked)} color="primary" />}
                  label="Оплачено ФОП"
                  labelPlacement="end"
                  sx={{ m: 0, userSelect: 'none', flexShrink: 0 }}
                />
                {isFopPaid && (
                  <Autocomplete
                    size="small"
                    options={fopUsers}
                    getOptionLabel={(option) => option.name || ''}
                    value={fopUsers.find(u => u._id === selectedFop) || null}
                    onChange={(e, newValue) => setSelectedFop(newValue?._id || '')}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        placeholder="Оберіть ФОП"
                        variant="outlined"
                        size="small"
                        sx={{ width: { xs: '100%', sm: 180 }, minWidth: { xs: '100%', sm: 180 } }}
                        InputProps={{
                          ...params.InputProps,
                          sx: { '& .MuiAutocomplete-inputRoot': { pl: 1 } }
                        }}
                      />
                    )}
                    disableClearable
                    openText="Відкрити"
                    closeText="Закрити"
                    clearText="Очистити"
                    noOptionsText="Немає варіантів"
                    ListboxProps={{
                      style: { maxHeight: 200 },
                      sx: { maxWidth: 'calc(100vw - 32px)' }
                    }}
                    sx={{ flexShrink: 0 }}
                  />
                )}
              </Box>
              <FormControlLabel
                control={<Switch checked={isSelfPickup} onChange={e => setIsSelfPickup(e.target.checked)} color="secondary" />}
                label="Самовивіз"
                labelPlacement="end"
                sx={{ m: 0, userSelect: 'none' }}
              />
            </Box>
            {sumParts > 0 ? (
              <Chip label={`Курс: ${insuranceRate?.toFixed(2)}`} color="primary" sx={{ bgcolor: 'primary.main', color: 'white', fontWeight: 500 }} />
            ) : (
              <Box sx={{ width: { xs: 'auto', sm: 90 }, height: 32 }} />
            )}
          </Box>
          </Box>
          <Box sx={{ p: 0, boxShadow: 'none', background: 'none', order: { xs: 1, md: 2 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>Запчастини</Typography>
              <Tooltip title="Очистити все">
                <IconButton size="small" onClick={handleClearAll} sx={{ color: 'error.main', ml: 'auto' }}>
                  <ClearIcon />
                </IconButton>
              </Tooltip>
            </Box>
            <List>
              {parts.map((part, idx) => (
                <ListItem key={idx}>
                  <ListItemText
                    primary={`${part.id ? part.id + " " : ""}${part.brandModel ? part.brandModel + " " : ""}${part.name}`}
                    secondary={part.selectedPriceType === "uah" ? (part.priceUa ? `Ціна: ${part.priceUa}грн` : undefined) : (part.price ? `Ціна: $${part.price}` : undefined)}
                  />
                  <ListItemSecondaryAction>
                    <IconButton onClick={() => handleEditPart(part, idx)} size="small"><EditIcon /></IconButton>
                    <IconButton onClick={() => handleDeletePart(idx)} size="small" color="error"><DeleteIcon /></IconButton>
                  </ListItemSecondaryAction>
                </ListItem>
              ))}
            </List>
            <Box sx={{ mt: 1 }}>
              <Buttons.Add text="Додати запчастину" onClick={handleAddPart} />
            </Box>
          </Box>
        </Box>
        {/* Повідомлення для Telegram на всю ширину */}
        <Box sx={{ mt: 2, position: 'relative' }}>
          <TextField
            label="Повідомлення для Telegram"
            value={message}
            multiline
            minRows={6}
            fullWidth
            InputProps={{ readOnly: true }}
            sx={{ whiteSpace: 'pre-wrap', wordBreak: 'keep-all' }}
          />
          <Tooltip title="Скопіювати">
            <IconButton
              size="small"
              sx={{ position: 'absolute', top: 8, right: 8, zIndex: 2 }}
              onClick={async () => {
                await navigator.clipboard.writeText(message);
                showNotification('Скопійовано!', 'success');
              }}
              aria-label="Скопіювати у буфер обміну"
            >
              <ContentCopyIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
        {/* Діалог для додавання/редагування запчастини залишаю без змін */}
        {openPartDialog && (
          <Dialog open={openPartDialog} onClose={() => setOpenPartDialog(false)}>
            <DialogTitle>{editingPart ? "Редагувати запчастину" : "Додати запчастину"}</DialogTitle>
            <DialogContent>
              <TextField
                label="Номер товару"
                value={partForm.id}
                onChange={e => {
                  let v = e.target.value.replace(/\D/g, "");
                  setPartForm(f => ({ ...f, id: v }));
                }}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setPartForm({ id: "", name: "", price: "", priceUa: "", brand: "", model: "", donorNumber: "", availability: 0, side: "", position: "", oeNameApplied: false, selectedPriceType: "usd" })}>
                        <ClearIcon />
                      </IconButton>
                    </InputAdornment>
                  ),
                  inputMode: 'numeric',
                }}
                inputProps={{ pattern: '[0-9]*' }}
                fullWidth
                margin="dense"
              />
              {/* Вилучено поле 'Марка та Модель' */}
              <TextField
                label="Назва"
                value={partForm.name}
                onChange={e => setPartForm(f => ({ ...f, name: e.target.value }))}
                fullWidth
                margin="dense"
              />
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                  <TextField
                    label="Ціна ($)"
                    value={partForm.price}
                    onChange={e => setPartForm(f => ({ ...f, price: e.target.value }))}
                    fullWidth
                    margin="dense"
                    sx={{ flex: 1 }}
                  />
                  <Box sx={{ display: 'flex', alignItems: 'center', mt: 1.5, px: 2 }}>
                    <Chip
                      icon={partForm.selectedPriceType === "usd" ? <span style={{ fontSize: '16px', fontWeight: 'bold' }}>$</span> : <span style={{ fontSize: '16px', fontWeight: 'bold' }}>₴</span>}
                      label={partForm.selectedPriceType === "usd" ? "USD" : "UAH"}
                      onClick={() => {
                        const newType = partForm.selectedPriceType === "usd" ? "uah" : "usd";
                        setPartForm(f => ({ ...f, selectedPriceType: newType }));
                      }}
                      clickable
                      color={partForm.selectedPriceType === "usd" ? "primary" : "success"}
                      variant={partForm.selectedPriceType === "usd" ? "filled" : "outlined"}
                      sx={{ cursor: 'pointer', transition: 'all 0.2s ease', '&:hover': { transform: 'scale(1.05)' } }}
                    />
                  </Box>
                  <TextField
                    label="Ціна (грн)"
                    value={partForm.priceUa}
                    onChange={e => setPartForm(f => ({ ...f, priceUa: e.target.value }))}
                    fullWidth
                    margin="dense"
                    sx={{ flex: 1 }}
                  />
                </Box>
                {partForm.price && partForm.priceUa && dollarRate && (
                  <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'center', mt: 0.5 }}>
                    Курс: {dollarRate.toFixed(2)} | Розрахунковий курс: {parseFloat(partForm.price) > 0 ? (parseFloat(partForm.priceUa) / parseFloat(partForm.price)).toFixed(2) : '-'}
                  </Typography>
                )}
              </Box>
              {/* Індикація наявності */}
              {partForm.id && (
                <Box sx={{ mt: 1, p: 1, borderRadius: 1, bgcolor: partForm.availability === 0 ? 'error.light' : 'success.light' }}>
                  <Typography variant="body2" color={partForm.availability === 0 ? 'error.contrastText' : 'success.contrastText'}>
                    Наявність: {partForm.availability} шт.
                    {partForm.availability === 0 && ' - Запчастина відсутня на складі!'}
                  </Typography>
                </Box>
              )}
            </DialogContent>
            <DialogActions>
              <Buttons.Cancel onClick={() => setOpenPartDialog(false)} />
              <Buttons.Custom
                type="primary"
                text={editingPart ? 'Змінити' : 'Додати'}
                onClick={handleSavePart}
                disabled={!canAddPart()}
              />
            </DialogActions>
          </Dialog>
        )}
        {openParseDialog && (
          <Dialog open={openParseDialog} onClose={(event, reason) => {
            if (reason !== 'backdropClick') {
              setOpenParseDialog(false);
            }
          }} maxWidth="xs" fullWidth>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pr: 1 }}>
              Вставте текст для розпізнавання
              <IconButton onClick={() => setOpenParseDialog(false)} sx={{ ml: 1 }}>
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <DialogContent>
              <Box sx={{ position: 'relative', mb: 2 }}>
                <TextField
                  label="Текст із замовлення/чату"
                  value={rawRecipientText}
                  onChange={e => setRawRecipientText(e.target.value)}
                  multiline
                  minRows={4}
                  fullWidth
                  autoFocus
                />
                <Box sx={{ position: 'absolute', top: 8, right: 16, zIndex: 2, display: 'flex', gap: 1 }}>
                  <Tooltip title="Вставити з буфера">
                    <IconButton size="small" onClick={async () => {
                      const text = await navigator.clipboard.readText();
                      setRawRecipientText(text);
                    }}>
                      <ContentPasteIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Очистити">
                    <IconButton size="small" onClick={() => setRawRecipientText("")}>
                      <ClearIcon />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
              {/* Попередній перегляд і редагування розпізнаних даних */}
              <TextField label="Телефон" value={parsedRecipient.phone || ""} onChange={e => setParsedRecipient(r => ({ ...r, phone: e.target.value }))} fullWidth margin="dense" />
              <TextField label="ПІБ" value={parsedRecipient.name || ""} onChange={e => setParsedRecipient(r => ({ ...r, name: e.target.value }))} fullWidth margin="dense" />
              <TextField label="Місто" value={parsedRecipient.city || ""} onChange={e => setParsedRecipient(r => ({ ...r, city: e.target.value }))} fullWidth margin="dense" />
              <TextField label="Нова Пошта/Адреса" value={parsedRecipient.np || ""} onChange={e => setParsedRecipient(r => ({ ...r, np: e.target.value }))} fullWidth margin="dense" />
            </DialogContent>
            <DialogActions>
              <Buttons.Cancel onClick={() => setOpenParseDialog(false)} />
              <Buttons.Custom
                type="primary"
                text="Застосувати"
                onClick={async () => {
                // Виправлення: якщо не адресна, у np лише номер
                const finalRecipient = {
                  ...parsedRecipient,
                  phone: normalizePhone(parsedRecipient.phone),
                  np: parsedRecipient.deliveryType !== "Адресна"
                    ? (parsedRecipient.np.match(/^\d+$/) ? parsedRecipient.np : parsedRecipient.np.replace(/[^0-9]/g, ""))
                    : parsedRecipient.np,
                  deliveryType: parsedRecipient.deliveryType || "Відділення"
                };
                setReceiver(r => ({ ...r, ...finalRecipient }));
                await saveParseCase(rawRecipientText, parsedRecipient, finalRecipient);
                setOpenParseDialog(false);
              }}
              />
            </DialogActions>
          </Dialog>
        )}
      </Paper>
    </Box>
  );
} 
