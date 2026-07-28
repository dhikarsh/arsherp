import { PrismaClient } from '@prisma/client';
import { Request, Response } from 'express';
import { AuthRequest } from './middleware/auth';

const prisma = new PrismaClient();

// GET semua produk
export const getProducts = async (req: Request, res: Response) => {
  try {
    const products = await prisma.product.findMany();
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching products', error });
  }
};

// GET produk by ID
export const getProductById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const product = await prisma.product.findUnique({ where: { id: Number(id) } });
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    res.status(200).json(product);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching product', error });
  }
};

// POST produk baru (hanya admin)
export const createProduct = async (req: AuthRequest, res: Response) => {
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
    res.status(201).json({ message: 'Product created successfully', product });
  } catch (error) {
    res.status(500).json({ message: 'Error creating product', error });
  }
};

// PUT update produk (hanya admin)
export const updateProduct = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, category, unit, price, stock, description } = req.body;
    const product = await prisma.product.update({
      where: { id: Number(id) },
      data: {
        name,
        category,
        unit,
        price: price ? parseFloat(price) : null,
        stock: stock ? parseInt(stock) : 0,
        description,
      },
    });
    res.status(200).json({ message: 'Product updated successfully', product });
  } catch (error) {
    res.status(500).json({ message: 'Error updating product', error });
  }
};

// DELETE produk (hanya admin)
export const deleteProduct = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.product.delete({ where: { id: Number(id) } });
    res.status(200).json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting product', error });
  }
};