// src/index.ts
import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

// Import auth
import { register, login } from './auth';

// Import middleware
import { authenticate, requireRole } from './middleware/auth';

// Import stock handlers
import {
  addStock,
  removeStock,
  getStockHistory,
  getLowStockProducts,
  getProductStock,
} from './stock';

import {
  createOrder,
  getAllOrders,
  getMyOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
} from './orders';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const prisma = new PrismaClient();

// Middleware global
app.use(cors());
app.use(express.json());

// =============================================
// ROUTE PUBLIC (Tidak perlu login)
// =============================================
app.get('/api/health', (req: Request, res: Response) => {
  res.status(200).json({ status: 'OK', message: 'ARSH ERP API is running!' });
});

app.post('/api/register', register);
app.post('/api/login', login);

// =============================================
// ROUTE PRODUCTS (Protected)
// =============================================

// CREATE PRODUCT (Hanya Admin)
app.post(
  '/api/products',
  authenticate,
  requireRole(['admin']),
  async (req: Request, res: Response) => {
    try {
      const { name, category, unit, price, stock, description } = req.body;

      const product = await prisma.product.create({
        data: {
          name,
          category,
          unit,
          price: price ? parseFloat(price) : null,
          stock: stock ? parseInt(stock) : 0,
          description,
        },
      });

      res.status(201).json({
        message: 'Product created successfully',
        product,
      });
    } catch (error) {
      console.error('Create product error:', error);
      res.status(500).json({ message: 'Gagal membuat produk' });
    }
  }
);

// GET ALL PRODUCTS (Semua user login)
app.get(
  '/api/products',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const products = await prisma.product.findMany({
        orderBy: { createdAt: 'desc' },
      });
      res.json(products);
    } catch (error) {
      console.error('Get products error:', error);
      res.status(500).json({ message: 'Gagal mengambil data produk' });
    }
  }
);

// GET PRODUCT BY ID (Semua user login)
app.get(
  '/api/products/:id',
  authenticate,
  async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const product = await prisma.product.findUnique({ where: { id } });

      if (!product) {
        return res.status(404).json({ message: 'Produk tidak ditemukan' });
      }

      res.json(product);
    } catch (error) {
      console.error('Get product error:', error);
      res.status(500).json({ message: 'Gagal mengambil data produk' });
    }
  }
);

// UPDATE PRODUCT (Hanya Admin)
app.put(
  '/api/products/:id',
  authenticate,
  requireRole(['admin']),
  async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const { name, category, unit, price, stock, description } = req.body;

      const product = await prisma.product.update({
        where: { id },
        data: {
          name,
          category,
          unit,
          price: price ? parseFloat(price) : null,
          stock: stock ? parseInt(stock) : undefined,
          description,
        },
      });

      res.json({
        message: 'Product updated successfully',
        product,
      });
    } catch (error) {
      console.error('Update product error:', error);
      res.status(500).json({ message: 'Gagal mengupdate produk' });
    }
  }
);

// DELETE PRODUCT (Hanya Admin)
app.delete(
  '/api/products/:id',
  authenticate,
  requireRole(['admin']),
  async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);

      await prisma.product.delete({
        where: { id },
      });

      res.json({ message: 'Product deleted successfully' });
    } catch (error) {
      console.error('Delete product error:', error);
      res.status(500).json({ message: 'Gagal menghapus produk' });
    }
  }
);

// =============================================
// ROUTE STOCK MANAGEMENT (Hanya Admin)
// =============================================
app.post(
  '/api/stock/add',
  authenticate,
  requireRole(['admin']),
  addStock
);

app.post(
  '/api/stock/remove',
  authenticate,
  requireRole(['admin']),
  removeStock
);

app.get(
  '/api/stock/history',
  authenticate,
  requireRole(['admin', 'sales']),
  getStockHistory
);

app.get(
  '/api/stock/low',
  authenticate,
  requireRole(['admin', 'sales']),
  getLowStockProducts
);

app.get(
  '/api/stock/product/:id',
  authenticate,
  requireRole(['admin', 'sales']),
  getProductStock
);

// =============================================
// ROUTE ORDER MANAGEMENT
// =============================================

// Create order (Consumer & Sales)
app.post(
  '/api/orders',
  authenticate,
  requireRole(['consumer', 'sales', 'admin']),
  createOrder
);

// Get all orders (Admin only)
app.get(
  '/api/orders',
  authenticate,
  requireRole(['admin']),
  getAllOrders
);

// Get my orders (Consumer & Sales)
app.get(
  '/api/orders/my',
  authenticate,
  requireRole(['consumer', 'sales', 'admin']),
  getMyOrders
);

// Get order by ID (Admin & Owner)
app.get(
  '/api/orders/:id',
  authenticate,
  requireRole(['admin', 'sales', 'consumer']),
  getOrderById
);

// Update order status (Admin & Sales)
app.put(
  '/api/orders/:id/status',
  authenticate,
  requireRole(['admin', 'sales']),
  updateOrderStatus
);

// Cancel order (Admin & Owner)
app.put(
  '/api/orders/:id/cancel',
  authenticate,
  requireRole(['admin', 'sales', 'consumer']),
  cancelOrder
);

// =============================================
// START SERVER
// =============================================
app.listen(PORT, () => {
  console.log(`✅ Server berjalan di http://localhost:${PORT}`);
});