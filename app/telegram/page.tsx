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
import ErrorBoundary from '../components/ErrorBoundary';
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ClearIcon from "@mui/icons-material/Clear";
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import Tooltip from '@mui/material/Tooltip';
import ContentPasteSearchIcon from '@mui/icons-material/ContentPasteSearch';
import CloseIcon from '@mui/icons-material/Close';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';

type PriceType = "usd" | "uah";

type PartItem = {
  id: string;
  name: string;
  price: string;
  priceUa: string;
  brand: string;
  model: string;
  donorNumber: string;
  availability: number;
  side: string;
  position: string;
  oeNameApplied: boolean;
  selectedPriceType: PriceType;
};

type FopUser = {
  _id: string;
  name: string;
};

type ParsedRecipient = {
  phone: string;
  name: string;
  city: string;
  np: string;
  deliveryType: string;
};

type RecipientFields = Pick<ParsedRecipient, "phone" | "name" | "city" | "np">;

const emptyPartForm = (): PartItem => ({
  id: "",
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
  selectedPriceType: "usd",
});

async function fetchPartByItemNumber(itemNumber: string) {
  if (!itemNumber) return null;
  const res = await fetch(`/api/parts?itemNumber=${encodeURIComponent(itemNumber)}&limit=1`);
  if (!res.ok) return null;
  const data = await res.json();
  if (data.parts && data.parts.length > 0) return data.parts[0];
  return null;
}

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

function getTemplateStructure(input: string, final: RecipientFields) {
  const lines = input.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const fields: (keyof RecipientFields)[] = ['phone', 'name', 'city', 'np'];
  return lines.map(line => {
    for (const f of fields) {
      if (final[f] && typeof final[f] === 'string' && final[f].length > 0 && line.includes(final[f])) {
        return f;
      }
    }
    return '';
  });
}

async function saveParseCase(input: string, parsed: ParsedRecipient, final: RecipientFields & { deliveryType?: string }) {
  try {
    const template = getTemplateStructure(input, final);
    await fetch("/api/parse-cases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input, parsed, final, template })
    });
  } catch {
    // Save is best-effort; parsing still applies locally
  }
}

// Глобальний кеш для stopwords
let stopwordsSet: Set<string> | null = null;
let stopwordsLoadingPromise: Promise<Set<string>> | null = null;
async function getStopwordsSet() {
  if (stopwordsSet) return stopwordsSet;
  if (stopwordsLoadingPromise) return stopwordsLoadingPromise;
  stopwordsLoadingPromise = (async () => {
    try {
      const res = await fetch('/lib/stopwords.json');
      if (!res.ok) throw new Error('Failed to load stopwords');
      const arr = await res.json();
      stopwordsSet = new Set((arr || []).map((w: string) => w.toLowerCase()));
      return stopwordsSet;
    } catch (err) {
      console.error('Error loading stopwords:', err);
      stopwordsSet = new Set();
      return stopwordsSet;
    } finally {
      stopwordsLoadingPromise = null;
    }
  })();
  return stopwordsLoadingPromise;
}

function TelegramPageContent() {
  // Встановлюємо заголовок сторінки
  useEffect(() => {
    document.title = 'Telegram - Каталог AT';
  }, []);
  
  const { showNotification } = useNotificationContext();
  const [parts, setParts] = useState<PartItem[]>([]);
  const [openPartDialog, setOpenPartDialog] = useState(false);
  const [editingPart, setEditingPart] = useState<(PartItem & { idx: number }) | null>(null);
  const [partForm, setPartForm] = useState<PartItem>(emptyPartForm());

  const [receiver, setReceiver] = useState({
    name: "",
    phone: "",
    city: "",
    np: "",
    insurance: "",
    cod: "",
    deliveryType: "Відділення",
    prepay: "",
    trackingNumber: ""
  });

  const [message, setMessage] = useState("");
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const [dollarRate, setDollarRate] = useState<number | null>(null);
  const [insuranceEdited, setInsuranceEdited] = useState(false);
  const [prepayEdited, setPrepayEdited] = useState(false);
  const [codEdited, setCodEdited] = useState(false);
  const [openParseDialog, setOpenParseDialog] = useState(false);
  const [rawRecipientText, setRawRecipientText] = useState("");
  const [parsedRecipient, setParsedRecipient] = useState<ParsedRecipient>({ phone: "", name: "", city: "", np: "", deliveryType: 'Відділення' });
  const [isFopPaid, setIsFopPaid] = useState(false);
  const [selectedFop, setSelectedFop] = useState<string | undefined>(undefined);
  const [fopUsers, setFopUsers] = useState<FopUser[]>([]);
  const [isSelfPickup, setIsSelfPickup] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Відновлення з localStorage
  useEffect(() => {
    try {
      const savedParts = localStorage.getItem("tg_parts");
      const savedReceiver = localStorage.getItem("tg_receiver");
      const savedMessage = localStorage.getItem("tg_message");
      if (savedParts) setParts(JSON.parse(savedParts));
      if (savedReceiver) {
        const parsed = JSON.parse(savedReceiver);
        setReceiver(r => ({ ...r, ...parsed, deliveryType: parsed.deliveryType || "Відділення" }));
      }
      if (savedMessage) setMessage(savedMessage);
    } catch (error) {
      console.error('Error loading from localStorage:', error);
    }
  }, []);
  // Збереження у localStorage
  useEffect(() => { localStorage.setItem("tg_parts", JSON.stringify(parts)); }, [parts]);
  useEffect(() => { localStorage.setItem("tg_receiver", JSON.stringify(receiver)); }, [receiver]);
  useEffect(() => { localStorage.setItem("tg_message", message); }, [message]);

  // Отримуємо курс долара при завантаженні сторінки
  useEffect(() => {
    fetch('/api/dollar-rate')
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch dollar rate');
        return res.json();
      })
      .then(data => setDollarRate(data.rate))
      .catch(err => {
        console.error('Error fetching dollar rate:', err);
        setDollarRate(null);
      });
  }, []);

  // Отримуємо відправників (ФОПів) при завантаженні сторінки
  useEffect(() => {
    fetch('/api/senders')
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch senders');
        return res.json();
      })
      .then(data => {
        if (data.senders) {
          setFopUsers(data.senders);
        }
      })
      .catch(err => {
        console.error('Error fetching senders:', err);
        setFopUsers([]);
      });
  }, []);

  // Завантажуємо дані паралельно і приховуємо loading після завершення
  useEffect(() => {
    // Попередньо завантажуємо stopwords, щоб уникнути затримок
    getStopwordsSet().catch(err => {
      console.error('Failed to preload stopwords:', err);
    });

    // Невелика затримка, щоб переконатися, що всі useEffect завершились
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 100);
    return () => clearTimeout(timer);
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
      setPartForm(f => ({ ...emptyPartForm(), id: f.id }));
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
        setPartForm(f => f.id === currentId ? { ...emptyPartForm(), id: currentId } : f);
      }
    }, 200);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partForm.id, dollarRate]);

  // Автоматична генерація повідомлення при зміні parts/receiver
  useEffect(() => {
    if (!isLoading) {
      handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, receiver, isFopPaid, selectedFop, isSelfPickup, isLoading]);

  useEffect(() => {
    if (!rawRecipientText) {
      setParsedRecipient({ phone: '', name: '', city: '', np: '', deliveryType: 'Відділення' });
      return;
    }
    let cancelled = false;
    let name = '';
    let phone = '';
    let city = '';
    let np = '';
    const deliveryType = 'Відділення';
    (async () => {
      const stopWords = await getStopwordsSet();
      try {
        const res = await fetch('/api/parse-cases/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: rawRecipientText })
        });
        if (!res.ok) throw new Error('Failed to search parse cases');
        const data = await res.json();
        if (data.ok && data.case && data.template && Array.isArray(data.case.template)) {
          const lines = rawRecipientText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
          const template = data.case.template;
          const result: ParsedRecipient = { phone: '', name: '', city: '', np: '', deliveryType: 'Відділення' };
          const usedWords = new Set<string>();
          template.forEach((field: string, idx: number) => {
            if (!field || !lines[idx]) return;
            const words = lines[idx].split(/\s+/).filter(Boolean);
            const uniqueWords = words.filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            if (uniqueWords.length) {
              (result as Record<string, string>)[field] = uniqueWords.join(' ');
              uniqueWords.forEach(w => usedWords.add(w));
            } else {
              (result as Record<string, string>)[field] = '';
            }
          });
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
          const filledFields = [result.phone, result.name, result.city, result.np].filter(Boolean).length;
          if (filledFields >= 2) {
            if (!cancelled) setParsedRecipient(result);
            return;
          }
        }
      } catch {
        // Fall through to heuristic parser
      }
      if (cancelled) return;
      const lines = rawRecipientText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const usedWords = new Set<string>();
      if (!phone) {
        let m = rawRecipientText.match(/\+38\s*\(\d{3}\)\s*\d{3}-\d{2}-\d{2}/);
        if (m) {
          phone = m[0].replace(/[^\d+]/g, '');
          phone.split(/\s+/).forEach(w => usedWords.add(w));
        } else {
          m = rawRecipientText.match(/\+?3?8?0\d{9}|\+?\d{10,13}/);
          if (m) {
            phone = m[0].replace(/[^\d+]/g, '').replace(/^380/, '+380');
            phone.split(/\s+/).forEach(w => usedWords.add(w));
          }
        }
      } else {
        phone.split(/\s+/).forEach(w => usedWords.add(w));
      }
      if (!name) {
        const m = rawRecipientText.match(/[А-ЯІЇЄ][а-яіїє']+ [А-ЯІЇЄ][а-яіїє']+( [А-ЯІЇЄ][а-яіїє']+)?/);
        if (m) {
          const words = m[0].split(/\s+/).filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
          name = words.join(' ');
          words.forEach(w => usedWords.add(w));
        }
      } else {
        name.split(/\s+/).forEach(w => usedWords.add(w));
      }
      if (!city) {
        for (const l of lines) {
          if (l.match(/^(?:м\.\s*)?[А-ЯІЇЄ][а-яіїє]+(?:\s+[А-ЯІЇЄ][а-яіїє]+)*$/) && !l.match(/вул|відділення|№/i)) {
            const words = l.split(/\s+/).filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            if (words.length > 0) {
              city = words.join(' ');
              words.forEach(w => usedWords.add(w));
              break;
            }
          }
        }
        if (!city) {
          let m = rawRecipientText.match(/(?:м\.\s*)?([А-ЯІЇЄ][а-яіїє]+(?:\s+[А-ЯІЇЄ][а-яіїє]+)*)(?:\s*[,:]|$)/i);
          if (!m) {
            m = rawRecipientText.match(/м\.\s*[^,\n]+(\([^\)]+\))?/i);
          }
          if (m) {
            const cityName = m[1] || m[0];
            const words = cityName.split(/\s+/).filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            city = words.join(' ');
            words.forEach(w => usedWords.add(w));
          }
        }
      } else {
        city.split(/\s+/).forEach(w => usedWords.add(w));
      }
      if (!np) {
        for (const l of lines) {
          const m = l.match(/відділення\s*№?\s*(\d+)/i);
          if (m) {
            const words = [m[1]].filter(w => !usedWords.has(w) && !stopWords.has(w.toLowerCase()));
            np = words.join(' ');
            words.forEach(w => usedWords.add(w));
            break;
          }
        }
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
      setParsedRecipient({ phone: normalizePhone(phone), name, city, np: np.replace(/^0+/g, '') || np, deliveryType });
    })();
    return () => { cancelled = true; };
  }, [rawRecipientText]);

  const handleAddPart = () => {
    setEditingPart(null);
    setPartForm(emptyPartForm());
    setOpenPartDialog(true);
  };

  const handleEditPart = (part: PartItem, idx: number) => {
    setEditingPart({ ...part, idx });
    setPartForm({
      id: part.id,
      name: part.name,
      price: part.price,
      priceUa: part.priceUa || "",
      brand: part.brand || "",
      model: part.model || "",
      donorNumber: part.donorNumber || "",
      availability: part.availability || 0,
      side: part.side || "",
      position: part.position || "",
      oeNameApplied: part.oeNameApplied || false,
      selectedPriceType: part.selectedPriceType || "usd",
    });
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

  const formatTrackingNumber = (number: string) => {
    // Формат: XX XXXX XXXX XXXX (перші 2 цифри, потім групи по 4)
    const digits = number.replace(/\D/g, "");
    if (digits.length < 2) return number;
    const firstTwo = digits.slice(0, 2);
    const rest = digits.slice(2);
    const groups = rest.match(/.{1,4}/g) || [];
    return `${firstTwo} ${groups.join(' ')}`;
  };

  const handleTrackingNumberPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text');
    const digits = pastedText.replace(/\D/g, "");
    const currentDigits = receiver.trackingNumber.replace(/\D/g, "");
    const newDigits = currentDigits + digits;
    const limitedDigits = newDigits.slice(0, 14);
    setReceiver(r => ({ ...r, trackingNumber: limitedDigits }));
  };

  const handlePhonePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text');
    const cleaned = pastedText.replace(/[^\d+]/g, "");
    const currentCleaned = receiver.phone.replace(/[^\d+]/g, "");
    const newPhone = currentCleaned + cleaned;
    if (newPhone.length > 13) {
      setReceiver(r => ({ ...r, phone: newPhone.slice(0, 13) }));
    } else {
      setReceiver(r => ({ ...r, phone: newPhone }));
    }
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
    // Номер відправки та ЕН
    if (receiver.trackingNumber) {
      lines.push("По створеній ЕН");
      lines.push(`**${formatTrackingNumber(receiver.trackingNumber)}**`);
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
    
    if (isSelfPickup) {
      if (receiver.insurance) {
        lines.push(`Самовивіз ${receiver.insurance}грн`);
      } else {
        const usdSum = parts
          .filter(p => p.selectedPriceType !== "uah")
          .reduce((acc, p) => acc + (parseFloat(p.price) || 0), 0);
        const uahSum = parts
          .filter(p => p.selectedPriceType === "uah")
          .reduce((acc, p) => acc + (parseFloat(p.priceUa) || 0), 0);
        if (uahSum > 0 && usdSum === 0) {
          lines.push(`Самовивіз ${uahSum}грн`);
        } else if (usdSum > 0 && uahSum === 0) {
          lines.push(`Самовивіз $${usdSum}`);
        } else if (usdSum > 0 && uahSum > 0) {
          lines.push(`Самовивіз $${usdSum} + ${uahSum}грн`);
        } else {
          lines.push(`Самовивіз`);
        }
      }
    } else {
      if (receiver.insurance) lines.push(`Страховка ${receiver.insurance}грн`);
      if (receiver.cod) lines.push(`Наложка ${receiver.cod}грн`);
    }
    if (isFopPaid) {
      lines.push('');
      const fopUser = fopUsers.find(u => u._id === selectedFop || u.name === selectedFop);
      const fopName = fopUser ? fopUser.name : selectedFop ?? '';
      const cleanFopName = fopName.replace(/^ФОП\s*/i, '').replace(/\s*ФОП$/i, '').trim();
      lines.push(`Оплачено на ФОП ${cleanFopName}`);
    }
    msg = lines.map(line => line.trimEnd()).join("\n").trim();
    msg = msg.replace(/\s*>/g, '>');
    setMessage(msg);
  };

  const handleClearReceiver = () => {
    setReceiver({ name: "", phone: "", city: "", np: "", insurance: "", cod: "", deliveryType: "Відділення", prepay: "", trackingNumber: "" });
    setInsuranceEdited(false);
    setPrepayEdited(false);
    setCodEdited(false);
    
    // Показуємо повідомлення про очищення
    showNotification('Дані отримувача очищено', 'info');
  };

  const handleClearAll = () => {
    setParts([]);
    setReceiver({ name: "", phone: "", city: "", np: "", insurance: "", cod: "", deliveryType: "Відділення", prepay: "", trackingNumber: "" });
    setIsFopPaid(false);
    setIsSelfPickup(false);
    setMessage("");
    localStorage.removeItem("tg_parts");
    localStorage.removeItem("tg_receiver");
    localStorage.removeItem("tg_message");
    
    // Показуємо повідомлення про очищення
    showNotification('Всі дані очищено', 'info');
  };

  const canAddPart = () => {
    if (!partForm.id) return false;
    if (editingPart) return true;
    if (partForm.availability === 0) return false;
    const count = parts.filter(p => p.id === partForm.id).length;
    return count < partForm.availability;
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
    try {
      const res = await fetch('/api/np-city-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query })
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.cities && data.cities.length > 0) return data.cities[0];
      return null;
    } catch (err) {
      console.error('Error looking up NP city:', err);
      return null;
    }
  };
  const npWarehouseLookup = async (cityRef: string, number: string) => {
    try {
      const res = await fetch('/api/np-warehouse-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cityRef, number })
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.warehouse || null;
    } catch (err) {
      console.error('Error looking up NP warehouse:', err);
      return null;
    }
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
          if (wh?.Number) {
            // Keep warehouse number only — Description is full address
            setParsedRecipient(r => ({ ...r, np: String(wh.Number) }));
          }
        }
      }
    })();
  }, [parsedRecipient.city, parsedRecipient.np]);

  const handleRetry = () => {
    setIsLoading(true);
    setError(null);
    // Перезавантажуємо сторінку
    window.location.reload();
  };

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
      {isLoading ? (
        <Paper elevation={4} sx={{ p: { xs: 2, sm: 4 }, width: '100%', maxWidth: 1200, borderRadius: 3, mx: 'auto', backgroundColor: 'background.paper', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200 }}>
          <Typography variant="body1" sx={{ color: 'text.secondary' }}>Завантаження...</Typography>
        </Paper>
      ) : error ? (
        <Paper elevation={4} sx={{ p: { xs: 2, sm: 4 }, width: '100%', maxWidth: 1200, borderRadius: 3, mx: 'auto', backgroundColor: 'background.paper', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 200, gap: 2 }}>
          <Typography variant="h6" color="error">Помилка завантаження</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>{error}</Typography>
          <Buttons.Custom type="primary" text="Повторити" onClick={handleRetry} />
        </Paper>
      ) : (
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
            onPaste={handlePhonePaste}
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
          <TextField
            label="Номер відправки (ЕН)"
            value={receiver.trackingNumber}
            onChange={e => {
              let v = e.target.value.replace(/\D/g, "");
              if (v.length > 14) v = v.slice(0, 14);
              setReceiver(r => ({ ...r, trackingNumber: v }));
            }}
            onPaste={handleTrackingNumberPaste}
            fullWidth
            margin="dense"
            inputProps={{ maxLength: 14, inputMode: 'numeric', pattern: '[0-9]*' }}
            InputProps={{
              endAdornment: receiver.trackingNumber && (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setReceiver(r => ({ ...r, trackingNumber: "" }))}>
                    <ClearIcon />
                  </IconButton>
                </InputAdornment>
              )
            }}
          />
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
                  control={<Switch checked={isFopPaid} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setIsFopPaid(e.target.checked)} color="primary" />}
                  label="Оплачено ФОП"
                  labelPlacement="end"
                  sx={{ m: 0, userSelect: 'none', flexShrink: 0 }}
                />
                {isFopPaid && (
                  <Autocomplete
                    size="small"
                    options={fopUsers}
                    getOptionLabel={(option) => option.name || ''}
                    value={fopUsers.find(u => u._id === selectedFop) || undefined}
                    onChange={(_e, newValue) => setSelectedFop(newValue?._id || undefined)}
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
                    sx={{ flexShrink: 0, display: isFopPaid ? 'block' : 'none' }}
                  />
                )}
              </Box>
              <FormControlLabel
                control={<Switch checked={isSelfPickup} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setIsSelfPickup(e.target.checked)} color="secondary" />}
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
                    primary={`${part.id ? part.id + " " : ""}${part.name}`}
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
                      <IconButton size="small" onClick={() => setPartForm(emptyPartForm())}>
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
                        const newType: PriceType = partForm.selectedPriceType === "usd" ? "uah" : "usd";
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
      )}
    </Box>
  );
}

export default function TelegramPage() {
  return (
    <ErrorBoundary>
      <TelegramPageContent />
    </ErrorBoundary>
  );
} 
