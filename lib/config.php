<?php
// Site settings shared by the booking form and the admin panel.
const PRIMARY_DOMAIN = 'smartew.in';
const ADMIN_HOST     = 'admin.smartew.in';
const WHATSAPP       = '917275135887';
const OWNER_EMAIL    = 'shariqshariq6632@gmail.com';
const FROM_EMAIL     = 'bookings@smartew.in';

// Admin login. Username is the business WhatsApp number (10 digits).
// Only bcrypt hashes are stored here, never the passwords themselves.
// To change a password run:  php -r 'echo password_hash("NEW PASSWORD", PASSWORD_BCRYPT, ["cost"=>12]);'
const ADMIN_USER = '7275135887';
const ADMIN_PASSWORD_HASHES = [
    '$2y$12$vT8Q9YeftKh4mp/v/nzp3uLJN8r4rpiPTx9Z42VMfi1FyJkEPWnLy', // main password
    '$2y$12$uSxObr/IJPRUYLx7ytuOXemIPgEt5dTKJ/Fp0pxcHwxNo7HIJ8gRu', // backup password
];
const ADMIN_SESSION_HOURS = 12;
