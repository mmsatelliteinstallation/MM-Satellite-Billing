
import {
    auth,
    db,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    collection,
    getDocs,
    doc,
    deleteDoc,
    runTransaction
} from "./firebase.js";

// =====================================
// MM SATELLITE BILLING APP
// =====================================

const ADMIN_UID = "rZcZtSXpojMH7BeXYEjYEzo5t2A2";
const STORAGE_KEY = "mmInvoices";

let invoices = [];
let currentInvoice = null;

const services = [
    "Freesat Full Set Installation",
    "Dialog Full Set Installation",
    "Freesat STB Installation",
    "Dialog STB Installation",
    "Satellite Re-Installation",
    "Dish Alignment",
    "LNB Replacement",
    "Cable Replacement",
    "Cable Repair",
    "Signal Repair"
];

const items = [
    "LNB",
    "RG6 Cable",
    "F Connector",
    "Dish Antenna",
    "Remote Control",
    "Power Adapter",
    "3 in 1 AV Cable",
    "HDMI Cable"
];

// =====================================
// STORAGE BACKUP
// =====================================

function getLocalInvoices() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch (error) {
        return [];
    }
}

function getInvoices() {
    return [...invoices];
}

// =====================================
// FIREBASE DATABASE
// =====================================

async function loadInvoicesFromFirebase() {
    const snapshot = await getDocs(collection(db, "invoices"));

    invoices = snapshot.docs.map(document => ({
        id: document.id,
        ...document.data()
    }));

    invoices.sort((a, b) =>
        String(b.invoiceNo).localeCompare(String(a.invoiceNo))
    );
}

// =====================================
// INVOICE NUMBER COUNTER
// =====================================

async function createInvoiceRecord(invoiceData) {
    const invoiceRef = doc(collection(db, "invoices"));
    const counterRef = doc(db, "counters", "invoices");

    let savedInvoice = null;

    await runTransaction(db, async transaction => {
        const counterSnapshot = await transaction.get(counterRef);

        const lastNumber = counterSnapshot.exists()
            ? Number(counterSnapshot.data().lastNumber || 0)
            : 0;

        const nextNumber = lastNumber + 1;

        const invoiceNo =
            "MM" + String(nextNumber).padStart(3, "0");

        savedInvoice = {
            ...invoiceData,
            invoiceNo,
            createdAt: new Date().toISOString()
        };

        transaction.set(counterRef, {
            lastNumber: nextNumber
        });

        transaction.set(invoiceRef, savedInvoice);
    });

    return {
        id: invoiceRef.id,
        ...savedInvoice
    };
}

// =====================================
// OLD INVOICE MIGRATION
// =====================================

async function migrateOldInvoices() {
    const oldInvoices = getLocalInvoices();

    if (oldInvoices.length === 0) return;

    const snapshot = await getDocs(collection(db, "invoices"));

    const existingKeys = new Set(
        snapshot.docs
            .map(item => item.data().legacyKey)
            .filter(Boolean)
    );

    for (const oldInvoice of oldInvoices) {
        const legacyKey = String(oldInvoice.invoiceNo || "");

        if (!legacyKey || existingKeys.has(legacyKey)) {
            continue;
        }

        const migratedInvoice = {
            date: oldInvoice.date || "",
            dateISO: oldInvoice.dateISO || "",
            customerName: oldInvoice.customerName || "",
            customerPhone: oldInvoice.customerPhone || "",
            customerAddress: oldInvoice.customerAddress || "",
            items: oldInvoice.items || [],
            subtotal: Number(oldInvoice.subtotal || 0),
            discount: Number(oldInvoice.discount || 0),
            total: Number(oldInvoice.total || 0),
            legacyKey,
            legacyInvoiceNo: legacyKey
        };

        await createInvoiceRecord(migratedInvoice);

        existingKeys.add(legacyKey);
    }

    await loadInvoicesFromFirebase();
}

// =====================================
// LOGIN / LOGOUT
// =====================================

async function adminLogin() {
    const email = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;

    const errorElement = document.getElementById("loginError");
    const loginButton = document.getElementById("loginButton");

    if (!email || !password) {
        errorElement.textContent = "Email and Password enter karanna.";
        return;
    }

    loginButton.disabled = true;
    loginButton.textContent = "Logging in...";

    errorElement.textContent = "";

    try {
        const result = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        if (result.user.uid !== ADMIN_UID) {
            await signOut(auth);

            errorElement.textContent =
                "Access denied. Admin account only.";
        }

    } catch (error) {
        errorElement.textContent =
            "Login failed: " + error.message;

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Login";
    }
}

async function adminLogout() {
    try {
        await signOut(auth);
    } catch (error) {
        alert("Logout error: " + error.message);
    }
}

function showLogin() {
    document.getElementById("loginSection").style.display = "block";
    document.getElementById("appContent").style.display = "none";
}

async function showApplication() {
    document.getElementById("loginSection").style.display = "none";
    document.getElementById("appContent").style.display = "block";

    try {
        await loadInvoicesFromFirebase();
        await migrateOldInvoices();

        updateDashboard();
        renderInvoiceHistory();
        renderCustomers();

        const serviceList = document.getElementById("serviceList");

        if (serviceList && serviceList.children.length === 0) {
            addServiceRow();
        }

        calculateInvoice();
        showHome();

    } catch (error) {
        console.error(error);
        alert("Database error: " + error.message);
    }
}

// =====================================
// SERVICE / ITEM DROPDOWN
// =====================================

function getServiceOptions() {
    return [...services, ...items];
}

function addServiceRow() {
    const serviceList = document.getElementById("serviceList");

    if (!serviceList) return;

    const row = document.createElement("div");
    row.className = "service-row";

    const select = document.createElement("select");
    select.className = "service";

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Select Service / Item";

    select.appendChild(defaultOption);

    getServiceOptions().forEach(name => {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        select.appendChild(option);
    });

    const price = document.createElement("input");
    price.type = "number";
    price.className = "price";
    price.placeholder = "Price (Rs.)";
    price.min = "0";
    price.step = "0.01";

    const qty = document.createElement("input");
    qty.type = "number";
    qty.className = "qty";
    qty.placeholder = "Qty";
    qty.min = "1";
    qty.value = "1";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-service";
    remove.textContent = "✖";

    remove.addEventListener("click", () => {
        row.remove();
        calculateInvoice();
    });

    [select, price, qty].forEach(element => {
        element.addEventListener("input", calculateInvoice);
        element.addEventListener("change", calculateInvoice);
    });

    row.append(select, price, qty);

    if (serviceList.children.length > 0) {
        row.appendChild(remove);
    }

    serviceList.appendChild(row);
}

// =====================================
// GET INVOICE ITEMS
// =====================================

function getInvoiceItems() {
    const rows = document.querySelectorAll(
        "#serviceList .service-row"
    );

    const result = [];

    rows.forEach(row => {
        const name = row.querySelector(".service")?.value;

        const price = Number(
            row.querySelector(".price")?.value || 0
        );

        const qty = Number(
            row.querySelector(".qty")?.value || 1
        );

        if (name && price > 0 && qty > 0) {
            result.push({
                name,
                price,
                qty,
                amount: price * qty
            });
        }
    });

    return result;
}

// =====================================
// CALCULATE INVOICE
// =====================================

function calculateInvoice() {
    const invoiceItems = getInvoiceItems();

    const subtotal = invoiceItems.reduce(
        (sum, item) => sum + item.amount,
        0
    );

    const discountInput = document.getElementById("discount");

    const discount = Math.min(
        Math.max(Number(discountInput?.value || 0), 0),
        subtotal
    );

    const total = subtotal - discount;

    const subtotalElement = document.getElementById("subtotalAmount");
    const totalElement = document.getElementById("totalAmount");

    if (subtotalElement) {
        subtotalElement.textContent =
            "Rs. " + subtotal.toFixed(2);
    }

    if (totalElement) {
        totalElement.textContent =
            "Rs. " + total.toFixed(2);
    }

    return {
        invoiceItems,
        subtotal,
        discount,
        total
    };
}

// =====================================
// DATE
// =====================================

function getInvoiceDate() {
    const now = new Date();

    const iso = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");

    const display = [
        String(now.getDate()).padStart(2, "0"),
        String(now.getMonth() + 1).padStart(2, "0"),
        now.getFullYear()
    ].join("/");

    return { iso, display };
}

// =====================================
// DASHBOARD
// =====================================

function updateDashboard() {
    const allInvoices = getInvoices();

    const totalIncome = allInvoices.reduce(
        (sum, invoice) => sum + Number(invoice.total || 0),
        0
    );

    const totalBills = allInvoices.length;

    const customers = new Set(
        allInvoices.map(invoice => invoice.customerPhone)
    );

    const incomeElement = document.getElementById("income");
    const billsElement = document.getElementById("bills");
    const customersElement = document.getElementById("customers");

    if (incomeElement) {
        incomeElement.textContent =
            "Rs. " + totalIncome.toFixed(2);
    }

    if (billsElement) {
        billsElement.textContent = totalBills;
    }

    if (customersElement) {
        customersElement.textContent = customers.size;
    }

    const reportIncome = document.getElementById("reportIncome");
    const reportBills = document.getElementById("reportBills");

    if (reportIncome) {
        reportIncome.textContent =
            "Total Income: Rs. " + totalIncome.toFixed(2);
    }

    if (reportBills) {
        reportBills.textContent =
            "Total Bills: " + totalBills;
    }
}

// =====================================
// PHONE NUMBER
// =====================================

function getInternationalNumber(phone) {
    let number = String(phone || "").replace(/\D/g, "");

    if (number.startsWith("0")) {
        number = "94" + number.substring(1);
    } else if (!number.startsWith("94")) {
        number = "94" + number;
    }

    return number;
}

// =====================================
// PDF INVOICE
// =====================================

function createPDF(invoice) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        alert(
            "PDF library load wela naha. Internet connection eka check karanna."
        );
        return null;
    }

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();

    let y = 20;

    pdf.setFontSize(20);

    pdf.text("MM SATELLITE INSTALLATION", 105, y, {
        align: "center"
    });

    y += 10;

    pdf.setFontSize(11);

    pdf.text("Contact: 072-4435490", 105, y, {
        align: "center"
    });

    y += 15;

    pdf.setFontSize(16);
    pdf.text("INVOICE", 15, y);

    y += 10;

    pdf.setFontSize(10);

    pdf.text("Invoice No: " + invoice.invoiceNo, 15, y);
    y += 7;

    pdf.text("Date: " + invoice.date, 15, y);
    y += 7;

    pdf.text("Customer: " + invoice.customerName, 15, y);
    y += 7;

    pdf.text("Phone: " + invoice.customerPhone, 15, y);
    y += 7;

    if (invoice.customerAddress) {
        const addressLines = pdf.splitTextToSize(
            "Address: " + invoice.customerAddress,
            180
        );

        pdf.text(addressLines, 15, y);
        y += addressLines.length * 6;
    }

    y += 5;

    pdf.text("Description", 15, y);
    pdf.text("Qty", 115, y);
    pdf.text("Price", 140, y);
    pdf.text("Amount", 195, y, { align: "right" });

    y += 3;
    pdf.line(15, y, 195, y);
    y += 8;

    (invoice.items || []).forEach(item => {
        const itemName = pdf.splitTextToSize(
            String(item.name),
            90
        );

        const rowHeight = Math.max(itemName.length * 6, 8);

        if (y + rowHeight > 270) {
            pdf.addPage();
            y = 20;
        }

        pdf.text(itemName, 15, y);
        pdf.text(String(item.qty), 115, y);

        pdf.text(
            Number(item.price).toFixed(2),
            140,
            y
        );

        pdf.text(
            Number(item.amount).toFixed(2),
            195,
            y,
            { align: "right" }
        );

        y += rowHeight;
    });

    if (y > 250) {
        pdf.addPage();
        y = 20;
    }

    y += 5;
    pdf.line(120, y, 195, y);
    y += 8;

    pdf.text(
        "Subtotal: Rs. " + Number(invoice.subtotal).toFixed(2),
        195,
        y,
        { align: "right" }
    );

    y += 8;

    pdf.text(
        "Discount: Rs. " + Number(invoice.discount).toFixed(2),
        195,
        y,
        { align: "right" }
    );

    y += 8;
    pdf.setFontSize(13);

    pdf.text(
        "TOTAL: Rs. " + Number(invoice.total).toFixed(2),
        195,
        y,
        { align: "right" }
    );

    y += 18;
    pdf.setFontSize(10);

    pdf.text(
        "Thank you for your business!",
        105,
        y,
        { align: "center" }
    );

    return pdf;
}

function downloadPDF(invoice) {
    const pdf = createPDF(invoice);

    if (!pdf) return;

    pdf.save(invoice.invoiceNo + ".pdf");
}

// =====================================
// SMS WITH FULL INVOICE DETAILS
// =====================================

function createSMS(invoice) {
    let message =
        "MM SATELLITE INSTALLATION\n" +
        "Invoice: " + invoice.invoiceNo + "\n" +
        "Date: " + invoice.date + "\n" +
        "Customer: " + invoice.customerName + "\n\n";

    message += "SERVICES / ITEMS:\n";

    (invoice.items || []).forEach((item, index) => {
        message +=
            (index + 1) + ". " +
            item.name + "\n" +
            "Qty: " + item.qty + "\n" +
            "Price: Rs. " +
            Number(item.price).toFixed(2) + "\n" +
            "Amount: Rs. " +
            Number(item.amount).toFixed(2) + "\n";
    });

    message +=
        "\nSubtotal: Rs. " +
        Number(invoice.subtotal).toFixed(2) +
        "\nDiscount: Rs. " +
        Number(invoice.discount).toFixed(2) +
        "\nTOTAL: Rs. " +
        Number(invoice.total).toFixed(2) +
        "\n\nThank you for choosing MM Satellite Installation.";

    return message;
}

function sendSMS(invoice) {
    const number = getInternationalNumber(
        invoice.customerPhone
    );

    const message = encodeURIComponent(
        createSMS(invoice)
    );

    window.location.href =
        "sms:" + number + "?body=" + message;
}

// =====================================
// WHATSAPP PDF SHARING
// =====================================

async function shareWhatsApp(invoice) {
    const phone = (invoice.customerPhone || "")
        .replace(/\D/g, "");

    if (!phone) {
        alert("Customer phone number eka naha!");
        return;
    }

    const whatsappNumber = getInternationalNumber(phone);

    const pdf = createPDF(invoice);

    if (!pdf) return;

    const blob = pdf.output("blob");

    const pdfFile = new File(
        [blob],
        invoice.invoiceNo + ".pdf",
        { type: "application/pdf" }
    );

    const whatsappURL =
        "https://wa.me/" + whatsappNumber;

    // Open customer WhatsApp chat
    window.open(whatsappURL, "_blank");

    // Share PDF using Android / browser share menu
    if (
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [pdfFile] })
    ) {
        try {
            await navigator.share({
                files: [pdfFile],
                title: invoice.invoiceNo
            });

        } catch (error) {
            if (error.name !== "AbortError") {
                alert("PDF sharing failed: " + error.message);
            }
        }

    } else {
        pdf.save(invoice.invoiceNo + ".pdf");

        alert(
            "PDF downloaded. WhatsApp chat eka open karala PDF attach karanna."
        );
    }
}

// =====================================
// SHARE BUTTONS
// =====================================

function showShareButtons(invoice) {
    const container = document.getElementById(
        "invoiceShareButtons"
    );

    if (!container) return;

    container.innerHTML = "";

    const whatsapp = document.createElement("button");

    whatsapp.type = "button";
    whatsapp.textContent = "WhatsApp PDF";
    whatsapp.className = "whatsapp-btn";

    whatsapp.addEventListener("click", () => {
        shareWhatsApp(invoice);
    });

    const sms = document.createElement("button");

    sms.type = "button";
    sms.textContent = "SMS";
    sms.className = "sms-btn";

    sms.addEventListener("click", () => {
        sendSMS(invoice);
    });

    container.append(whatsapp, sms);
}

// =====================================
// CLEAR INVOICE FORM
// =====================================

function clearInvoiceForm() {
    [
        "customerName",
        "customerPhone",
        "customerAddress",
        "discount"
    ].forEach(id => {
        const element = document.getElementById(id);

        if (element) {
            element.value = id === "discount" ? "0" : "";
        }
    });

    const serviceList = document.getElementById("serviceList");

    if (serviceList) {
        serviceList.innerHTML = "";
        addServiceRow();
    }

    calculateInvoice();
}

// =====================================
// SAVE INVOICE
// =====================================

async function saveInvoice() {
    const saveButton = document.getElementById("saveInvoice");

    const customerName =
        document.getElementById("customerName")?.value.trim();

    const customerPhone =
        document.getElementById("customerPhone")?.value.trim();

    const customerAddress =
        document.getElementById("customerAddress")?.value.trim();

    if (!customerName || !customerPhone) {
        alert(
            "Customer name saha phone number eka athulath karanna."
        );
        return;
    }

    const calculation = calculateInvoice();

    if (calculation.invoiceItems.length === 0) {
        alert("At least one service or item add karanna.");
        return;
    }

    if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";
    }

    try {
        const date = getInvoiceDate();

        const invoiceData = {
            date: date.display,
            dateISO: date.iso,
            customerName,
            customerPhone,
            customerAddress,
            items: calculation.invoiceItems,
            subtotal: calculation.subtotal,
            discount: calculation.discount,
            total: calculation.total
        };

        const invoice = await createInvoiceRecord(invoiceData);

        currentInvoice = invoice;

        invoices.unshift(invoice);

        updateDashboard();
        renderInvoiceHistory();
        renderCustomers();

        downloadPDF(invoice);

        alert(
            "Invoice saved successfully!\nInvoice No: " +
            invoice.invoiceNo
        );

        clearInvoiceForm();

        showShareButtons(invoice);

        showPage("invoiceSection");

    } catch (error) {
        console.error(error);
        alert("Invoice save failed: " + error.message);

    } finally {
        if (saveButton) {
            saveButton.disabled = false;
            saveButton.textContent = "SAVE INVOICE";
        }
    }
}

// =====================================
// INVOICE HISTORY
// =====================================

function renderInvoiceHistory() {
    const container = document.getElementById(
        "invoiceHistoryList"
    );

    if (!container) return;

    const allInvoices = [...getInvoices()];

    container.innerHTML = "";

    if (allInvoices.length === 0) {
        container.innerHTML = "<p>No invoices found.</p>";
        return;
    }

    allInvoices.forEach(invoice => {
        const card = document.createElement("div");
        card.className = "history-card";

        const title = document.createElement("h3");
        title.textContent = invoice.invoiceNo;

        const details = document.createElement("p");

        details.textContent =
            invoice.customerName + " | " +
            invoice.date + " | Rs. " +
            Number(invoice.total).toFixed(2);

        const download = document.createElement("button");

        download.type = "button";
        download.textContent = "Download PDF";

        download.addEventListener("click", () => {
            downloadPDF(invoice);
        });

        const del = document.createElement("button");

        del.type = "button";
        del.textContent = "Delete";

        del.addEventListener("click", async () => {
            if (!confirm("Me invoice eka delete karannada?")) {
                return;
            }

            try {
                await deleteDoc(
                    doc(db, "invoices", invoice.id)
                );

                invoices = invoices.filter(
                    item => item.id !== invoice.id
                );

                renderInvoiceHistory();
                renderCustomers();
                updateDashboard();

                alert("Invoice deleted successfully.");

            } catch (error) {
                alert("Delete failed: " + error.message);
            }
        });

        card.append(title, details, download, del);

        container.appendChild(card);
    });
}

// =====================================
// CUSTOMER RECORDS
// =====================================

function renderCustomers() {
    const container = document.getElementById("customerRecords");

    if (!container) return;

    const customerMap = new Map();

    getInvoices().forEach(invoice => {
        customerMap.set(invoice.customerPhone, {
            name: invoice.customerName,
            phone: invoice.customerPhone,
            address: invoice.customerAddress || ""
        });
    });

    container.innerHTML = "";

    if (customerMap.size === 0) {
        container.innerHTML = "<p>No customers found.</p>";
        return;
    }

    customerMap.forEach(customer => {
        const card = document.createElement("div");
        card.className = "customer-card";

        const name = document.createElement("h3");
        name.textContent = customer.name;

        const phone = document.createElement("p");
        phone.textContent = "Phone: " + customer.phone;

        const address = document.createElement("p");
        address.textContent = "Address: " + customer.address;

        card.append(name, phone, address);

        container.appendChild(card);
    });
}

// =====================================
// MONTHLY REPORT
// =====================================

function showMonthlyReport() {
    const month = document.getElementById("reportMonth")?.value;

    if (!month) {
        alert("Please select a month.");
        return;
    }

    const monthlyInvoices = getInvoices().filter(invoice => {
        if (invoice.dateISO) {
            return invoice.dateISO.startsWith(month);
        }

        const parts = String(invoice.date || "").split("/");

        if (parts.length !== 3) return false;

        return (
            parts[2] + "-" + parts[1].padStart(2, "0") === month
        );
    });

    const income = monthlyInvoices.reduce(
        (sum, invoice) => sum + Number(invoice.total || 0),
        0
    );

    const incomeElement = document.getElementById("monthlyIncome");
    const billsElement = document.getElementById("monthlyBills");
    const list = document.getElementById("monthlyReportList");

    if (incomeElement) {
        incomeElement.textContent =
            "Total Income: Rs. " + income.toFixed(2);
    }

    if (billsElement) {
        billsElement.textContent =
            "Total Bills: " + monthlyInvoices.length;
    }

    if (list) {
        list.innerHTML = "";

        if (monthlyInvoices.length === 0) {
            list.textContent = "No invoices for this month.";

        } else {
            monthlyInvoices.forEach(invoice => {
                const row = document.createElement("p");

                row.textContent =
                    invoice.date + " | " +
                    invoice.customerName + " | Rs. " +
                    Number(invoice.total).toFixed(2);

                list.appendChild(row);
            });
        }
    }
}

// =====================================
// PAGE NAVIGATION
// =====================================

function showPage(pageId) {
    const mainMenu = document.getElementById("mainMenu");

    if (mainMenu) {
        mainMenu.style.display = "none";
    }

    document.querySelectorAll(".app-page").forEach(page => {
        page.style.display = "none";
    });

    const page = document.getElementById(pageId);

    if (page) {
        page.style.display = "block";
    }

    updateDashboard();
}

function showHome() {
    document.querySelectorAll(".app-page").forEach(page => {
        page.style.display = "none";
    });

    const mainMenu = document.getElementById("mainMenu");

    if (mainMenu) {
        mainMenu.style.display = "block";
    }

    updateDashboard();
}

function newInvoice() {
    currentInvoice = null;

    const buttons = document.getElementById(
        "invoiceShareButtons"
    );

    if (buttons) {
        buttons.innerHTML = "";
    }

    clearInvoiceForm();

    showPage("invoiceSection");
}

// =====================================
// MAKE FUNCTIONS AVAILABLE TO HTML
// =====================================

window.showPage = showPage;
window.showHome = showHome;
window.newInvoice = newInvoice;
window.showMonthlyReport = showMonthlyReport;

// =====================================
// INITIAL SETUP
// =====================================

document.addEventListener("DOMContentLoaded", () => {

    document.querySelectorAll(".app-page").forEach(page => {
        page.style.display = "none";
    });

    document.getElementById("loginButton")
        ?.addEventListener("click", adminLogin);

    document.getElementById("logoutButton")
        ?.addEventListener("click", adminLogout);

    document.getElementById("addService")
        ?.addEventListener("click", addServiceRow);

    document.getElementById("discount")
        ?.addEventListener("input", calculateInvoice);

    document.getElementById("saveInvoice")
        ?.addEventListener("click", saveInvoice);

    document.getElementById("adminPassword")
        ?.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                adminLogin();
            }
        });

    onAuthStateChanged(auth, async user => {
        if (user) {
            if (user.uid !== ADMIN_UID) {
                await signOut(auth);

                showLogin();

                document.getElementById("loginError").textContent =
                    "Access denied. Admin account only.";

                return;
            }

            await showApplication();

        } else {
            showLogin();
        }
    });

});
