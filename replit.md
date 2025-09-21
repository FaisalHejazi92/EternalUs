# EternalUs - Personal Messaging PWA

## Overview

EternalUs is a personal Progressive Web Application (PWA) designed exclusively for two users, Faisal and Batool, to send instant "I miss you" messages to each other. The application combines real-time messaging capabilities with PWA features to provide a native-like mobile experience with offline support and push notifications.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

The client-side is built with React and TypeScript, utilizing a modern component-based architecture:

- **React 18**: Core framework for building the user interface
- **TypeScript**: Provides static typing for better development experience and error prevention
- **Vite**: Development server and build tool for fast compilation and hot module replacement
- **TanStack Query**: Manages server state, caching, and data synchronization
- **Wouter**: Lightweight routing solution for navigation
- **Tailwind CSS**: Utility-first CSS framework for styling
- **Shadcn/ui**: Pre-built component library for consistent UI elements
- **Radix UI**: Accessible, unstyled component primitives

### Backend Architecture

The server is built on Express.js with real-time capabilities:

- **Express.js**: Web application framework handling HTTP requests and API routes
- **WebSocket Server**: Real-time bidirectional communication for instant messaging
- **In-memory Storage**: Temporary data storage using Map structures for development
- **Session Management**: Device registration and user activity tracking

### PWA Features

The application implements comprehensive PWA capabilities:

- **Service Worker**: Handles caching strategies and offline functionality
- **Web App Manifest**: Defines app metadata for installation and native-like appearance
- **Push Notifications**: Browser-based notifications for incoming messages
- **Offline Support**: Cached resources allow basic functionality without network connectivity
- **Installable**: Can be installed on mobile devices as a standalone app

### Real-time Messaging System

WebSocket-based communication enables instant message delivery:

- **Connection Management**: Automatic reconnection with exponential backoff
- **Device Registration**: Each client registers with a unique device ID
- **Message Broadcasting**: Real-time message distribution between connected clients
- **Connection Status**: Live updates on connection state for better user experience

### Database Design

Current implementation uses in-memory storage with defined schema for future database integration:

- **Devices Table**: Stores device information, user associations, and activity status
- **Messages Table**: Records message history with sender, receiver, and delivery status
- **Schema Validation**: Zod schemas ensure data integrity and type safety

### Authentication & Authorization

Simple identity-based system tailored for two-user scenario:

- **Name Selection**: Users choose between "Faisal" or "Batool" identities
- **Device ID**: Unique identifier stored in localStorage for session persistence
- **No Traditional Auth**: Simplified approach suitable for personal use case

### Styling Architecture

Consistent design system using modern CSS approaches:

- **Design Tokens**: CSS custom properties for colors, spacing, and typography
- **Dark Theme**: Application defaults to dark mode with customizable theme variables
- **Responsive Design**: Mobile-first approach with adaptive layouts
- **Component Variants**: Class Variance Authority for systematic component styling

## External Dependencies

### Core Runtime Dependencies

- **@neondatabase/serverless**: PostgreSQL database client for serverless environments
- **drizzle-orm**: Type-safe ORM for database operations and migrations
- **ws**: WebSocket library for real-time server communication
- **express**: Web server framework
- **react & react-dom**: Frontend framework and DOM renderer

### UI & Styling

- **@radix-ui/***: Comprehensive set of accessible UI primitives
- **tailwindcss**: Utility-first CSS framework
- **class-variance-authority**: Utility for creating component variants
- **clsx**: Conditional className utility

### Development & Build Tools

- **vite**: Frontend build tool and development server
- **typescript**: Static type checking
- **tsx**: TypeScript execution for server development
- **esbuild**: Fast JavaScript bundler for production builds

### Database & Validation

- **drizzle-kit**: Database migration and introspection tools
- **zod**: Runtime type validation and schema parsing
- **drizzle-zod**: Integration between Drizzle ORM and Zod validation

### Additional Utilities

- **@tanstack/react-query**: Server state management and caching
- **date-fns**: Date manipulation and formatting
- **nanoid**: URL-safe unique string ID generator
- **react-hook-form**: Form state management and validation