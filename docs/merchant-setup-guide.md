# Connecting your Shopify store to Holler

This takes about 10 minutes. You won't need to install an app or write any code. Everything happens in your Shopify admin.

There are three parts:

1. **Send new orders to Holler.** You'll add two webhooks to your store.
2. **Send us your order history.** You'll export two files from Shopify.
3. **Share the key and files with us securely.**

You need to be the store owner, or a staff member with access to **Settings**, **Orders** and **Customers**.

---

## Part 1: Send new orders to Holler

A webhook is a notice Shopify sends whenever something happens in your store. You'll add two: one when an order is placed and one when an order changes, for example when it's paid, fulfilled or refunded.

1. In your Shopify admin, go to **Settings** (bottom left), then **Notifications**.
2. Click **Webhooks**. On some stores it's at the bottom of the Notifications page.
3. Click **Create webhook** and fill in:
   - **Event:** Order creation
   - **Format:** JSON
   - **URL:** `https://app.withholler.com/webhooks/store`
   - **Webhook API version:** the newest one in the list
4. Click **Save**.
5. Click **Create webhook** again and fill it in the same way, except:
   - **Event:** Order update
6. Click **Save**.

Please don't click **Send test notification**. It sends a made-up sample order that would show up in your Holler account as a real one.

### Copy your signing key

Below your list of webhooks, Shopify shows a line like:

> Your webhooks will be signe
> \d with **1a2b3c4d…**

Copy that whole key. It's how Holler knows the orders really came from your store. Treat it like a password and send it only through the secure link in Part 3.

### Find your store's Shopify address

We also need your store's **.myshopify.com** address. It isn't your public website address. To find it:

- Go to **Settings → Domains** and look for the address ending in **.myshopify.com**.
- Or look at your admin's web address. If it's `admin.shopify.com/store/your-store`, your address is `your-store.myshopify.com`.

---

## Part 2: Export your order history

Webhooks only cover orders placed from now on. These two files give Holler your past orders, so we can tell first-time customers from repeat ones.

### Orders

1. Go to **Orders**.
2. Click **Export** (top right).
3. Choose **All orders** and **Plain CSV file**.
4. Click **Export orders**.

For a large store, Shopify emails you a download link instead of downloading the file right away. That can take a few minutes.

### Customers

1. Go to **Customers**.
2. Click **Export** (top right).
3. Choose **All customers** and **Plain CSV file**.
4. Click **Export customers**.

Export both files **after** you set up the webhooks in Part 1, so no orders fall between the two.

---

## Part 3: Send everything to us securely

Use the secure upload link we sent you to share:

- Your **signing key**
- Your **.myshopify.com address**
- The **orders** CSV file
- The **customers** CSV file

**Please don't send any of these by regular email or chat.** The key and the files are sensitive. Once you've uploaded them, delete the CSV files from your computer and your Downloads folder.

We'll confirm once your store is connected and your history is loaded.

---

## How we handle your data

- **Past orders:** we keep order numbers, dates, totals, products and Shopify customer IDs. We delete names, emails, phone numbers and addresses as soon as the import runs, and never store them.
- **New orders:** to contact customers for research calls, we keep each customer's first name, phone number and city and state. These are encrypted. Everything else that isn't needed is discarded.
- **Your signing key** is stored encrypted on our servers and used only to confirm that orders came from your store.

## How to disconnect

Go to **Settings → Notifications → Webhooks** and delete the two Holler webhooks. Holler stops receiving your orders immediately. Then contact us if you'd like your stored data deleted.
